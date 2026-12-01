import * as DocumentPicker from 'expo-document-picker';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { attachReceipt, createTransaction, importTransactions, observeAllTransactions, type NewTransactionInput } from '@/data/repositories';
import type { Account, Category, Transaction } from '@/domain/types';
import { detectOwnTransferTarget, suggestCategoryId } from '@/features/import/categorize';
import { buildMemory, memoryKey, type Learned } from '@/features/import/learning';
import { findMatch, type MatchKind } from '@/features/import/matching';
import { parseMutationText, type MutationRow } from '@/features/import/parseMutation';
import { parseReceipt, type ParsedReceipt, type PaymentHint } from '@/features/import/parseReceipt';
import type { TransactionLookup } from '@/features/transactions/grouping';
import { useLookup } from '@/features/transactions/useLookup';
import { useObservable } from '@/hooks/useObservable';
import { formatShortDate } from '@/lib/date';
import { formatRupiah } from '@/lib/money';
import { promptPassword } from '@/lib/prompt';
import { getSavedPdfPasswords, savePdfPassword, unlockPdf } from '@/features/import/pdfPasswords';
import { recognizeLines } from '@/services/ocr';
import { discardPicked, readPickedText } from '@/services/files';
import { DateTimeField } from '@/ui/DateTimeField';
import { extractPdfText } from '@/services/pdf';
import { prepareImage, saveReceiptImage } from '@/services/receipts';
import { Card } from '@/ui/components';
import { Field, MoneyField, OptionPills, PrimaryButton, ScreenHeader } from '@/ui/form';
import { Icon } from '@/ui/Icon';
import { colors, radius, spacing, tint, type } from '@/ui/theme';
import { showActionSheet, showAlert } from '@/ui/dialog';
import { haptic } from '@/lib/haptics';

type Mode = 'receipt' | 'mutation' | 'ewallet';
const EMPTY: Transaction[] = [];

export default function ImportScreen() {
  const [mode, setMode] = useState<Mode>('receipt');
  return (
    <View style={styles.root}>
      <ScreenHeader title="Impor transaksi" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.modes}>
          {(
            [
              { id: 'receipt', title: 'Struk', sub: 'Foto belanja', icon: 'doc.text.viewfinder', color: '#166534' },
              { id: 'mutation', title: 'Mutasi', sub: 'Mandiri', icon: 'building.columns.fill', color: '#075985' },
              { id: 'ewallet', title: 'E-wallet', sub: 'DANA / OVO', icon: 'photo', color: '#7E22CE' },
            ] as const
          ).map((m) => (
            <Pressable
              key={m.id}
              onPress={() => setMode(m.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: mode === m.id }}
              style={[styles.modeCard, { borderColor: mode === m.id ? colors.primary : 'transparent' }]}>
              <View style={[styles.modeIcon, { backgroundColor: tint(m.color) }]}>
                <Icon name={m.icon} size={18} color={m.color} />
              </View>
              <Text style={[type.bodyStrong, { color: colors.text }]}>{m.title}</Text>
              <Text style={[type.small, { color: colors.textMuted }]}>{m.sub}</Text>
            </Pressable>
          ))}
        </View>
        {mode === 'mutation' ? <MutationImport /> : <ImageImport key={mode} source={mode === 'ewallet' ? 'ewallet' : 'receipt'} />}
      </ScrollView>
    </View>
  );
}

// =====================================================================
// Struk & tangkapan layar e-wallet
// =====================================================================

function accountForPayment(hint: PaymentHint, accounts: Account[], source: 'receipt' | 'ewallet'): string | null {
  const byName = (n: string) => accounts.find((a) => a.name.toUpperCase() === n)?.id;
  const firstOf = (k: Account['kind']) => accounts.find((a) => a.kind === k)?.id;
  switch (hint) {
    case 'dana':
      return byName('DANA') ?? firstOf('ewallet') ?? null;
    case 'ovo':
      return byName('OVO') ?? firstOf('ewallet') ?? null;
    case 'gopay':
    case 'shopeepay':
      return firstOf('ewallet') ?? null;
    case 'cash':
      return firstOf('cash') ?? null;
    case 'qris':
    case 'debit':
    case 'credit':
      return firstOf('bank') ?? null;
    default:
      return source === 'ewallet' ? (firstOf('ewallet') ?? null) : (firstOf('cash') ?? accounts[0]?.id ?? null);
  }
}

function ImageImport({ source }: { source: 'receipt' | 'ewallet' }) {
  const { accounts, categories } = useLookup();
  const allTx = useObservable(observeAllTransactions, [], EMPTY);
  const expenseCats = categories.filter((c) => c.type === 'expense');

  const [busy, setBusy] = useState(false);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedReceipt | null>(null);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(() => new Date());
  const [accountId, setAccountId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [merge, setMerge] = useState(true);
  const [maxDate] = useState(() => new Date(Date.now() + 86_400_000));

  const match = useMemo(
    () => (amount > 0 ? findMatch({ externalRef: null, amount, type: 'expense', occurredAt: date.getTime() }, allTx.filter((t) => !t.receiptFile)) : null),
    [amount, date, allTx],
  );

  const pick = async (from: 'camera' | 'library') => {
    let res: ImagePicker.ImagePickerResult;
    if (from === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        showAlert('Akses kamera ditolak', 'Izinkan kamera di Pengaturan untuk memotret struk.', [
          { text: 'Batal', style: 'cancel' },
          ...(Platform.OS === 'web' ? [] : [{ text: 'Buka Pengaturan', onPress: () => Linking.openSettings() }]),
        ]);
        return;
      }
      res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
    } else {
      res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 }); // PHPicker: tanpa izin galeri penuh
    }
    if (res.canceled || !res.assets[0]) return;

    setBusy(true);
    try {
      const uri = await prepareImage(res.assets[0].uri, res.assets[0].width);
      const lines = await recognizeLines(uri);
      if (lines.length === 0) throw new Error('Tidak ada teks terbaca.');
      const r = parseReceipt(lines);
      setImageUri(uri);
      setParsed(r);
      setTitle(r.merchant ?? '');
      setAmount(r.total ?? 0);
      setDate(r.date ?? new Date());
      setAccountId(accountForPayment(r.payment, accounts, source));
      setCategoryId(suggestCategoryId(`${r.merchant ?? ''}\n${r.rawText}`, 'expense', categories));
      setMerge(true);
    } catch (e) {
      showAlert('Gagal membaca', `${e instanceof Error ? e.message : String(e)} Pastikan foto jelas, cahaya cukup, dan struk diratakan.`);
    } finally {
      setBusy(false);
    }
  };

  const effAccount = accountId ?? accounts[0]?.id ?? null;
  const effCategory = categoryId ?? expenseCats[0]?.id ?? null;
  const willMerge = merge && match?.kind === 'likely' && match.existing;

  const onSave = async () => {
    if (!imageUri) return;
    setBusy(true);
    try {
      const receiptFile = await saveReceiptImage(imageUri);
      const items = parsed?.items.slice(0, 8).map((i) => i.name).join(', ') ?? '';
      if (willMerge && match.existing) {
        await attachReceipt(match.existing.id, receiptFile, title);
      } else {
        const input: NewTransactionInput = {
          type: 'expense',
          amount,
          accountId: effAccount ?? '',
          categoryId: effCategory,
          note: [title, items && source === 'receipt' ? `(${items})` : ''].filter(Boolean).join(' ').slice(0, 500),
          occurredAt: date.getTime(),
          source,
          receiptFile,
        };
        await createTransaction(input);
      }
      haptic.success();
      router.back();
    } catch (e) {
      showAlert('Gagal menyimpan', e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  if (busy && !parsed) {
    return (
      <View style={styles.busy}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[type.body, { color: colors.textMuted }]}>Membaca teks di iPhone…</Text>
      </View>
    );
  }

  if (!parsed || !imageUri) {
    return (
      <View style={{ gap: spacing.lg }}>
        <Info
          icon="lock.fill"
          text={
            source === 'receipt'
              ? 'Foto struk dari atas sampai baris TOTAL. Teks dibaca langsung di iPhone, tidak ada yang dikirim ke internet.'
              : 'iOS tidak mengizinkan aplikasi membaca notifikasi DANA/OVO. Ambil tangkapan layar bukti transaksi, lalu pilih di sini.'
          }
        />
        {source === 'receipt' ? <PrimaryButton label="Ambil foto struk" onPress={() => pick('camera')} /> : null}
        <PrimaryButton label={source === 'receipt' ? 'Pilih dari galeri' : 'Pilih tangkapan layar'} tone={source === 'receipt' ? 'secondary' : 'primary'} onPress={() => pick('library')} />
        <Text style={[type.caption, { color: colors.textMuted }]}>
          Tips: letakkan struk di permukaan rata & gelap, hindari bayangan HP, dan segera foto struk thermal sebelum pudar.
        </Text>
      </View>
    );
  }

  const conf = { high: ['Keyakinan tinggi', '#166534', '#DCFCE7'], medium: ['Periksa nominal', '#92400E', colors.warningSoft], low: ['Keyakinan rendah · cek semua', colors.danger, colors.dangerSoft] }[parsed.confidence];

  return (
    <View style={{ gap: spacing.lg }}>
      <Card style={styles.preview}>
        <Image source={{ uri: imageUri }} style={styles.thumb} contentFit="cover" accessibilityLabel="Foto yang dibaca" />
        <View style={{ flex: 1, gap: 8 }}>
          <Text style={[styles.badge, { color: conf[1], backgroundColor: conf[2] }]}>{conf[0]}</Text>
          {parsed.items.length > 0 ? (
            parsed.items.slice(0, 5).map((it, i) => (
              <View key={i} style={styles.between}>
                <Text style={[type.small, { color: colors.text, flex: 1 }]} numberOfLines={1}>
                  {it.name}
                </Text>
                <Text style={[type.small, { color: colors.textMuted }]}>{it.amount.toLocaleString('id-ID')}</Text>
              </View>
            ))
          ) : (
            <Text style={[type.small, { color: colors.textMuted }]}>Rincian barang tidak terbaca.</Text>
          )}
          {parsed.items.length > 5 ? <Text style={[type.small, { color: colors.textMuted }]}>+{parsed.items.length - 5} barang lain</Text> : null}
        </View>
      </Card>

      {match?.kind === 'likely' && match.existing ? (
        <View style={styles.mergeBox}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[type.bodyStrong, { color: '#78350F' }]}>Mirip transaksi yang sudah ada</Text>
            <Text style={[type.caption, { color: '#78350F' }]}>
              {formatShortDate(new Date(match.existing.occurredAt))} · {formatRupiah(match.existing.amount)}
              {match.existing.note ? ` · ${match.existing.note}` : ''}. Gabungkan = foto ditempel ke transaksi itu, tanpa transaksi baru.
            </Text>
          </View>
          <Switch value={merge} onValueChange={setMerge} trackColor={{ true: colors.warning }} accessibilityLabel="Gabungkan ke transaksi yang ada" />
        </View>
      ) : null}

      {!willMerge ? (
        <>
          <Field label={source === 'receipt' ? 'Toko / catatan' : 'Untuk / catatan'} value={title} onChangeText={setTitle} maxLength={120} />
          <MoneyField label="Total" value={amount} onChange={setAmount} />
          <View style={styles.dateRow}>
            <Text style={[type.body, { color: colors.text, flex: 1 }]}>Waktu</Text>
            <DateTimeField value={date} maximumDate={maxDate} onChange={setDate} />
          </View>
          <OptionPills label="Dibayar dari" options={accounts.map((a) => ({ value: a.id, label: a.name, color: a.color }))} value={effAccount} onChange={setAccountId} />
          <OptionPills label="Kategori (saran otomatis)" options={expenseCats.map((c) => ({ value: c.id, label: c.name }))} value={effCategory} onChange={setCategoryId} />
        </>
      ) : null}

      <PrimaryButton label={busy ? 'Menyimpan…' : willMerge ? 'Gabungkan ke transaksi' : 'Simpan transaksi'} onPress={onSave} disabled={busy || (!willMerge && amount <= 0)} />
      <PrimaryButton label="Ulangi" tone="secondary" onPress={() => setParsed(null)} disabled={busy} />
    </View>
  );
}

// =====================================================================
// Mutasi rekening
// =====================================================================

interface PlannedRow {
  row: MutationRow;
  input: NewTransactionInput;
  match: MatchKind;
  label: string;
  /** Asal pilihan kategori/transfer: diubah manual di layar ini, hasil belajar, atau aturan bawaan. */
  origin: 'override' | 'learned' | 'rule';
  direction: 'in' | 'out';
}

/** Rencana impor: arah, transfer ke e-wallet sendiri, kategori, dan status duplikat per baris. */
function planMutationRows(
  rows: MutationRow[] | null,
  effAccount: string | null,
  flipped: Record<string, boolean>,
  overrides: Record<string, Learned>,
  memory: Map<string, Learned>,
  accounts: Account[],
  categories: Category[],
  allTx: Transaction[],
  lookup: TransactionLookup,
): PlannedRow[] {
  if (!rows || !effAccount) return [];
  const used = new Set<string>();
  const valid = (c: Learned | undefined, direction: 'in' | 'out'): c is Learned => {
    if (!c) return false;
    if (c.kind === 'transfer') return c.otherAccountId !== effAccount && accounts.some((a) => a.id === c.otherAccountId);
    return categories.some((x) => x.id === c.categoryId && x.type === (direction === 'in' ? 'income' : 'expense'));
  };
  return rows.map((row) => {
    const direction = flipped[row.ref] ? (row.direction === 'in' ? 'out' : 'in') : row.direction;
    const override = overrides[row.ref];
    const learned = memory.get(memoryKey(direction, row.description));
    let origin: PlannedRow['origin'] = 'rule';
    let choice: Learned | null = null;
    if (valid(override, direction)) {
      choice = override;
      origin = 'override';
    } else if (valid(learned, direction)) {
      choice = learned;
      origin = 'learned';
    } else {
      const own = direction === 'out' ? detectOwnTransferTarget(row.description, accounts, effAccount) : null;
      choice = own
        ? { kind: 'transfer', otherAccountId: own }
        : { kind: 'category', categoryId: suggestCategoryId(row.description, direction === 'in' ? 'income' : 'expense', categories) ?? '' };
    }

    const isTransfer = choice.kind === 'transfer';
    const other = choice.kind === 'transfer' ? choice.otherAccountId : null;
    const txType = isTransfer ? 'transfer' : direction === 'in' ? 'income' : 'expense';
    const input: NewTransactionInput = {
      type: txType,
      amount: row.amount,
      // Transfer masuk dari rekening sendiri: uang berpindah DARI akun lain KE rekening ini.
      accountId: isTransfer && direction === 'in' ? other! : effAccount,
      toAccountId: isTransfer ? (direction === 'in' ? effAccount : other) : null,
      categoryId: choice.kind === 'category' ? choice.categoryId || null : null,
      note: row.description.slice(0, 200),
      occurredAt: row.date.getTime(),
      source: 'mutation',
      externalRef: row.ref,
    };
    const m = findMatch({ externalRef: row.ref, amount: row.amount, type: txType, occurredAt: input.occurredAt }, allTx, used);
    if (m.existing) used.add(m.existing.id);
    const otherName = other ? lookup.accounts.get(other)?.name : '';
    const label = isTransfer
      ? direction === 'in'
        ? `Transfer dari ${otherName}`
        : `Transfer ke ${otherName}`
      : (lookup.categories.get(input.categoryId ?? '')?.name ?? 'Tanpa kategori');
    return { row, input, match: m.kind, label, origin, direction };
  });
}

function MutationImport() {
  const { accounts, categories, lookup } = useLookup();
  const allTx = useObservable(observeAllTransactions, [], EMPTY);
  const banks = accounts.filter((a) => a.kind === 'bank');
  const [accountId, setAccountId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [rows, setRows] = useState<MutationRow[] | null>(null);
  const [off, setOff] = useState<Record<string, boolean>>({}); // ref → dicentang manual (true=ya, false=tidak)
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  const [overrides, setOverrides] = useState<Record<string, Learned>>({});
  const [busy, setBusy] = useState(false);
  const effAccount = accountId ?? banks.find((b) => b.name.toUpperCase() === 'MANDIRI')?.id ?? banks[0]?.id ?? accounts[0]?.id ?? null;

  // Tanpa useMemo manual: React Compiler (aktif di app.json) memoize otomatis.
  const memory = effAccount ? buildMemory(allTx, effAccount) : new Map<string, Learned>();
  const planned = planMutationRows(rows, effAccount, flipped, overrides, memory, accounts, categories, allTx, lookup);

  /** Koreksi per baris. Setelah diimpor, pilihan ini menjadi "pelajaran" untuk impor berikutnya. */
  const changeRow = (p: PlannedRow) => {
    const cats = categories.filter((c) => c.type === (p.direction === 'in' ? 'income' : 'expense'));
    const owns = accounts.filter((a) => a.id !== effAccount);
    const choices: Learned[] = [
      ...cats.map((c): Learned => ({ kind: 'category', categoryId: c.id })),
      ...owns.map((a): Learned => ({ kind: 'transfer', otherAccountId: a.id })),
    ];
    const options = [
      ...cats.map((c) => c.name),
      ...owns.map((a) => (p.direction === 'in' ? `Transfer dari ${a.name} (rekening sendiri)` : `Transfer ke ${a.name} (rekening sendiri)`)),
      'Batal',
    ];
    showActionSheet({ title: 'Catat sebagai', options, cancelButtonIndex: options.length - 1 }, (i) => {
      const choice = choices[i];
      if (choice) setOverrides((o) => ({ ...o, [p.row.ref]: choice }));
    });
  };

  const isChecked = (p: PlannedRow) => p.match !== 'exact' && (off[p.row.ref] ?? p.match === 'none');
  const selected = planned.filter(isChecked);

  const read = (source: string) => {
    const parsed = parseMutationText(source);
    if (parsed.length === 0) {
      showAlert(
        'Format mutasi belum dikenali',
        'Teksnya sudah terbaca (lihat kotak teks), tapi baris transaksinya belum dikenali. Gulir kotak teks ke bagian transaksi lalu ambil tangkapan layar (tutupi nama & nomor rekening) untuk dipakai menyesuaikan pembaca.',
      );
      return;
    }
    setOff({});
    setFlipped({});
    setRows(parsed);
  };

  const pickFile = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'text/csv', 'text/plain', 'public.comma-separated-values-text', 'public.plain-text'],
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets[0]) return;
    const asset = res.assets[0];
    setBusy(true);
    try {
      let content: string;
      if (asset.mimeType === 'application/pdf' || /\.pdf$/i.test(asset.name)) {
        const saved = await getSavedPdfPasswords();
        const outcome = await unlockPdf(
          (pw) => extractPdfText(asset.uri, pw),
          saved,
          async (reason) => {
            setBusy(false);
            const pw = await promptPassword(
              reason === 'wrong' ? 'Password salah' : reason === 'saved-failed' ? 'Password tersimpan tidak cocok' : 'PDF terkunci',
              reason === 'wrong'
                ? 'Periksa huruf besar/kecil dan angka. Ketuk "Tampilkan" untuk melihat yang Anda ketik.'
                : 'Masukkan password PDF (formatnya biasanya dijelaskan di email e-Statement dari bank).',
              'Buka',
            );
            setBusy(true);
            return pw;
          },
        );
        if (!outcome) return;
        const result = outcome.result;
        if (result.locked) throw new Error('PDF tidak bisa dibuka: password salah 3 kali. Coba lagi, atau cek format password di email e-Statement.');
        if (outcome.typed) {
          const typed = outcome.typed;
          // Tanya hanya setelah password terbukti benar; disimpan lokal di perangkat ini saja.
          showAlert(
            'Ingat password ini?',
            'Disimpan hanya di iPhone ini (tidak ke internet, tidak ikut file cadangan). Lain kali PDF dibuka otomatis. Bisa dihapus di Lainnya.',
            [
              { text: 'Tidak', style: 'cancel' },
              { text: 'Ingat', onPress: () => void savePdfPassword(typed) },
            ],
          );
        }
        if (!result.text.trim()) throw new Error('PDF tidak berisi teks (mungkin hasil scan gambar). Coba unduh ulang dari aplikasi bank.');
        content = result.text;
      } else {
        content = await readPickedText(asset.uri);
      }
      setText(content.slice(0, 200_000));
      read(content);
    } catch (e) {
      showAlert('Gagal membaca file', e instanceof Error ? e.message : String(e));
    } finally {
      discardPicked(asset.uri); // salinan sementara
      setBusy(false);
    }
  };

  const onImport = async () => {
    setBusy(true);
    try {
      const n = await importTransactions(selected.map((p) => p.input));
      haptic.success();
      showAlert('Impor selesai', `${n} transaksi ditambahkan.`, [{ text: 'OK', onPress: () => router.back() }]);
    } catch (e) {
      showAlert('Gagal mengimpor', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!rows) {
    return (
      <View style={{ gap: spacing.lg }}>
        <Info
          icon="doc.text"
          text="Buka mutasi atau e-Statement dari Livin' by Mandiri, atau pilih file PDF (PDF berpassword didukung), CSV, atau TXT. Bisa juga salin teksnya dan tempel di bawah. Semua dibaca di iPhone."
        />
        <OptionPills label="Rekening" options={banks.map((a) => ({ value: a.id, label: a.name, color: a.color }))} value={effAccount} onChange={setAccountId} />
        <View style={{ gap: 6 }}>
          <Text style={styles.label}>Teks mutasi</Text>
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            placeholder={'01/12/2026 TRSF E-BANKING DB ... 500.000,00 DB 9.700.000,00'}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Teks mutasi"
            style={styles.textArea}
            autoCorrect={false}
            autoCapitalize="none"
          />
        </View>
        <PrimaryButton label="Baca mutasi" onPress={() => read(text)} disabled={!text.trim() || !effAccount} />
        <PrimaryButton label={busy ? 'Membaca file…' : 'Pilih file PDF / CSV / TXT'} tone="secondary" onPress={pickFile} disabled={busy} />
      </View>
    );
  }

  const exact = planned.filter((p) => p.match === 'exact').length;
  return (
    <View style={{ gap: spacing.lg }}>
      <Card style={styles.summary}>
        <Stat label="terbaca" value={planned.length} />
        <Stat label="dipilih" value={selected.length} color={colors.primaryPressed} />
        <Stat label="sudah ada" value={exact} color={colors.textMuted} />
      </Card>
      <Text style={[type.caption, { color: colors.textMuted }]}>
        Yang sudah pernah diimpor dilewati otomatis. “Mungkin sudah dicatat” tidak dicentang; centang bila memang transaksi berbeda. Ketuk “Ubah” untuk membetulkan kategori atau menandai transfer ke rekening sendiri, dan Arus akan mengingatnya di impor berikutnya.
      </Text>
      <Card>
        {planned.map((p, i) => {
          const on = isChecked(p);
          const out = p.input.type !== 'income';
          return (
            <View key={p.row.ref} style={[styles.mutRow, i > 0 && styles.divider, p.match === 'exact' && { opacity: 0.5 }]}>
              <Pressable
                onPress={() => p.match !== 'exact' && setOff((o) => ({ ...o, [p.row.ref]: !on }))}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on, disabled: p.match === 'exact' }}
                accessibilityLabel={`${p.label}, ${formatRupiah(p.row.amount)}`}
                style={styles.mutMain}>
                <View style={[styles.box, on ? styles.boxOn : styles.boxOff]}>{on ? <Icon name="checkmark" size={13} color={colors.textOnDark} /> : null}</View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={[type.caption, { color: colors.text, fontWeight: '600' }]} numberOfLines={1}>
                    {p.label}
                  </Text>
                  <Text style={[type.small, { color: colors.textMuted }]} numberOfLines={1}>
                    {formatShortDate(p.row.date)} · {p.row.description}
                  </Text>
                  {p.match !== 'none' ? (
                    <Text style={[type.small, { color: colors.warning, fontWeight: '600' }]}>{p.match === 'exact' ? 'Sudah diimpor' : 'Mungkin sudah dicatat'}</Text>
                  ) : null}
                </View>
                <Text style={[type.caption, { color: p.input.type === 'transfer' ? colors.text : out ? colors.expense : colors.income, fontWeight: '600' }]}>
                  {p.input.type === 'transfer' ? '' : out ? '−' : '+'}
                  {p.row.amount.toLocaleString('id-ID')}
                </Text>
              </Pressable>
              {p.match !== 'exact' ? (
                <View style={styles.rowActions}>
                  <Pressable onPress={() => changeRow(p)} accessibilityRole="button" accessibilityLabel={`Ubah kategori ${p.row.description}`} hitSlop={6} style={styles.changeBtn}>
                    <Text style={[type.small, { color: colors.primary, fontWeight: '700' }]}>Ubah</Text>
                  </Pressable>
                  {p.origin !== 'rule' ? (
                    <Text style={[type.small, { color: colors.income, fontWeight: '600' }]}>{p.origin === 'learned' ? '✓ Diingat dari impor sebelumnya' : '✓ Diubah'}</Text>
                  ) : null}
                </View>
              ) : null}
              {p.row.uncertain && p.match !== 'exact' ? (
                <Pressable onPress={() => setFlipped((f) => ({ ...f, [p.row.ref]: !f[p.row.ref] }))} accessibilityRole="button" style={styles.flip}>
                  <Text style={[type.small, { color: colors.primary, fontWeight: '600' }]}>Arah ditebak · ubah ke {out ? 'masuk' : 'keluar'}</Text>
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </Card>
      <PrimaryButton label={busy ? 'Mengimpor…' : `Impor ${selected.length} transaksi`} onPress={onImport} disabled={busy || selected.length === 0} />
      <PrimaryButton label="Kembali ke teks" tone="secondary" onPress={() => setRows(null)} disabled={busy} />
    </View>
  );
}

function Stat({ label, value, color = colors.text }: { label: string; value: number; color?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <Text style={[type.title, { color }]}>{value}</Text>
      <Text style={[type.small, { color: colors.textMuted }]}>{label}</Text>
    </View>
  );
}

function Info({ icon, text }: { icon: string; text: string }) {
  return (
    <View style={styles.info}>
      <Icon name={icon} size={18} color="#1E3A8A" />
      <Text style={[type.caption, { color: '#1E3A8A', flex: 1, lineHeight: 19 }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, paddingTop: spacing.sm, gap: spacing.xl, paddingBottom: 48 },
  modes: { flexDirection: 'row', gap: spacing.sm },
  modeCard: { flex: 1, backgroundColor: colors.surface, borderRadius: 16, padding: 12, gap: 6, borderWidth: 2, minHeight: 104 },
  modeIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  busy: { alignItems: 'center', gap: 12, paddingVertical: 48 },
  info: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 16, backgroundColor: colors.primarySoft },
  preview: { flexDirection: 'row', gap: 14, padding: spacing.lg },
  thumb: { width: 88, height: 150, borderRadius: 12, backgroundColor: colors.surfaceMuted },
  badge: { alignSelf: 'flex-start', fontSize: 12, fontWeight: '600', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  mergeBox: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: colors.warningSoft },
  dateRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  label: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  textArea: { minHeight: 160, maxHeight: 280, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 12, fontSize: 13, color: colors.text, fontFamily: 'Menlo', textAlignVertical: 'top' },
  summary: { flexDirection: 'row', paddingVertical: 14 },
  mutRow: { paddingHorizontal: 14, paddingVertical: 10, gap: 6 },
  mutMain: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  boxOff: { backgroundColor: colors.surface, borderColor: '#C7CCD6' },
  flip: { marginLeft: 32, minHeight: 32, justifyContent: 'center' },
  rowActions: { marginLeft: 32, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  changeBtn: { minHeight: 30, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
});
