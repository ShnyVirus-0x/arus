import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { observeAllTransactions } from '@/data/repositories';
import { updateSettings, useSettings } from '@/data/settings';
import type { Transaction } from '@/domain/types';
import { getPayPeriod } from '@/features/budget/period';
import { clearPdfPasswords, getSavedPdfPasswords } from '@/features/import/pdfPasswords';
import { useLookup } from '@/features/transactions/useLookup';
import { useObservable } from '@/hooks/useObservable';
import { useToday } from '@/hooks/useToday';
import { promptPassword, promptRupiah, promptText } from '@/lib/prompt';
import { MIN_PASSWORD_LENGTH, validatePassword } from '@/features/backup/encryption';
import { applyBackup, decryptPickedBackup, exportBackup, exportCsv, pickBackup } from '@/services/backupFiles';
import { prepareLock } from '@/services/LockGate';
import { NOTIFICATIONS_SUPPORTED, requestNotificationPermission } from '@/services/notifications';
import { Card } from '@/ui/components';
import { GroupTitle, ListRow } from '@/ui/form';
import { colors, spacing, type } from '@/ui/theme';
import { showAlert } from '@/ui/dialog';

const EMPTY: Transaction[] = [];

export default function MoreScreen() {
  const insets = useSafeAreaInsets();
  const settings = useSettings();
  const today = useToday();
  const { lookup } = useLookup();
  const allTx = useObservable(observeAllTransactions, [], EMPTY);
  const [busy, setBusy] = useState(false);
  const [savedPdf, setSavedPdf] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      getSavedPdfPasswords()
        .then((l) => alive && setSavedPdf(l.length))
        .catch(() => undefined);
      return () => {
        alive = false;
      };
    }, []),
  );
  const onClearPdf = () =>
    showAlert('Hapus password PDF tersimpan?', 'Lain kali Anda perlu mengetik password saat membuka e-Statement.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          await clearPdfPasswords();
          setSavedPdf(0);
        },
      },
    ]);
  const period = useMemo(() => getPayPeriod(today, settings.payday, settings.weekendRule), [today, settings.payday, settings.weekendRule]);

  const fail = (e: unknown) => showAlert('Gagal', e instanceof Error ? e.message : String(e));
  const save = (patch: Parameters<typeof updateSettings>[0]) => updateSettings(patch).catch(fail);

  const askDay = async (title: string, message: string, initial: number): Promise<number | null> => {
    const value = await promptRupiah(title, message, String(initial));
    if (value === null) return null;
    if (value < 1 || value > 31) {
      showAlert('Tanggal tidak valid', 'Masukkan angka 1 sampai 31.');
      return null;
    }
    return value;
  };
  const onPayday = async () => {
    const value = await askDay(
      'Awal periode',
      'Tanggal mulai periode anggaran. 1 = per bulan kalender (sama dengan e-Statement); 25 = dari gajian ke gajian. Data tidak berubah, hanya cara pengelompokannya.',
      settings.payday,
    );
    if (value !== null) save({ payday: value });
  };
  const onSalaryDay = async () => {
    const value = await askDay('Tanggal gajian', 'Tanggal gaji biasanya masuk. Dipakai untuk kartu pengingat "Gaji sudah masuk?" di Beranda.', settings.salaryDay);
    if (value !== null) save({ salaryDay: value });
  };

  const onName = async () => {
    const value = await promptText('Nama panggilan', 'Ditampilkan di Beranda. Kosongkan untuk memakai salam.', settings.displayName);
    if (value !== null) save({ displayName: value.slice(0, 40) });
  };

  const onLock = async (on: boolean) => {
    if (on) {
      let ready = false;
      try {
        ready = await prepareLock();
      } catch {
        ready = false;
      }
      if (!ready) {
        return showAlert('Face ID belum siap', 'Pastikan Face ID atau kode sandi aktif di Pengaturan iPhone, lalu izinkan Arus memakainya.');
      }
    }
    save({ lockEnabled: on });
  };

  const onReminders = async (on: boolean) => {
    if (on && !(await requestNotificationPermission())) {
      return showAlert('Notifikasi ditolak', 'Izinkan notifikasi untuk Arus di Pengaturan iPhone.');
    }
    save({ billReminders: on });
  };

  const guarded = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const onBackup = () =>
    guarded(async () => {
      const password = await promptPassword('Password cadangan', `Minimal ${MIN_PASSWORD_LENGTH} karakter. File hanya bisa dibuka dengan password ini — jika lupa, cadangan TIDAK bisa dipulihkan.`);
      if (password === null) return;
      const problem = validatePassword(password);
      if (problem) return showAlert('Password terlalu pendek', problem);
      const again = await promptPassword('Ulangi password', 'Ketik sekali lagi untuk memastikan.');
      if (again === null) return;
      if (again !== password) return showAlert('Password tidak sama', 'Silakan ulangi.');
      await exportBackup(settings, password);
    });

  const onRestore = () =>
    guarded(async () => {
      const picked = await pickBackup();
      if (!picked) return;
      let backup;
      if (picked.kind === 'encrypted') {
        const password = await promptPassword('Buka cadangan', 'Masukkan password cadangan.', 'Buka');
        if (password === null) return;
        backup = await decryptPickedBackup(picked.text, password);
      } else {
        backup = picked.backup;
      }
      const chosen = backup;
      await new Promise<void>((resolve) =>
        showAlert(
          'Pulihkan cadangan?',
          `Cadangan ${chosen.exportedAt.slice(0, 10)} berisi ${chosen.transactions.length} transaksi. SEMUA data saat ini akan diganti.`,
          [
            { text: 'Batal', style: 'cancel', onPress: () => resolve() },
            {
              text: 'Ganti data',
              style: 'destructive',
              onPress: () =>
                applyBackup(chosen)
                  .then(() => showAlert('Berhasil', 'Data dipulihkan.'))
                  .catch(fail)
                  .finally(resolve),
            },
          ],
        ),
      );
    });

  return (
    <ScrollView style={styles.root} contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}>
      <Text style={[type.largeTitle, { color: colors.text }]} accessibilityRole="header">
        Lainnya
      </Text>

      <Group title="Fitur">
        <ListRow icon="target" color={colors.primary} title="Anggaran" subtitle="Batas total & per kategori" onPress={() => router.push('/budgets')} />
        <ListRow divider icon="calendar" color={colors.warning} title="Tagihan & target" subtitle="Tagihan berulang, target tabungan" onPress={() => router.push('/plans')} />
        <ListRow divider icon="doc.text.viewfinder" color="#7E22CE" title="Impor" subtitle="Struk, mutasi Mandiri, DANA/OVO" onPress={() => router.push('/import')} />
        <ListRow divider icon="building.columns.fill" color="#075985" title="Kelola akun" subtitle="Rekening, e-wallet, tunai, cocokkan saldo" onPress={() => router.push('/accounts')} />
        <ListRow divider icon="tag.fill" color={colors.income} title="Kategori" subtitle="Tambah, ubah, arsipkan" onPress={() => router.push('/categories')} />
      </Group>

      <Group title="Periode anggaran">
        <ListRow
          icon="calendar"
          color={colors.primary}
          title="Awal periode"
          subtitle={`${settings.payday === 1 ? 'Per bulan kalender' : 'Mulai tiap tanggal ' + settings.payday} · sekarang ${period.label}`}
          value={`Tgl ${settings.payday}`}
          onPress={onPayday}
        />
        <ListRow divider icon="briefcase.fill" color={colors.income} title="Tanggal gajian" subtitle="Untuk pengingat gaji di Beranda" value={`Tgl ${settings.salaryDay}`} onPress={onSalaryDay} />
        <ListRow
          divider
          icon="calendar.badge.clock"
          color={colors.primary}
          title="Maju jika akhir pekan"
          subtitle="Tanggal gajian & awal periode yang jatuh di Sabtu/Minggu dimajukan ke Jumat"
          right={<Switch value={settings.weekendRule === 'previous-workday'} onValueChange={(on) => save({ weekendRule: on ? 'previous-workday' : 'none' })} trackColor={{ true: colors.income }} accessibilityLabel="Maju jika akhir pekan" />}
        />
      </Group>

      <Group title="Keamanan & notifikasi">
        <ListRow
          icon="faceid"
          color={colors.primary}
          title="Kunci dengan Face ID"
          subtitle="Juga menyembunyikan layar di app switcher"
          right={<Switch value={settings.lockEnabled} onValueChange={onLock} trackColor={{ true: colors.income }} accessibilityLabel="Kunci dengan Face ID" />}
        />
        {NOTIFICATIONS_SUPPORTED ? (
          <ListRow
            divider
            icon="bell.fill"
            color={colors.warning}
            title="Pengingat tagihan"
            subtitle="H-3 dan hari jatuh tempo, jam 09.00"
            right={<Switch value={settings.billReminders} onValueChange={onReminders} trackColor={{ true: colors.income }} accessibilityLabel="Pengingat tagihan" />}
          />
        ) : (
          <ListRow divider icon="bell.fill" color={colors.textMuted} title="Pengingat tagihan" subtitle="Versi web: tagihan terdekat tampil di Beranda (iOS tidak mengizinkan notifikasi terjadwal dari web app)." />
        )}
        <ListRow
          divider
          icon="lock.fill"
          color={savedPdf ? colors.primary : colors.textMuted}
          title="Password PDF tersimpan"
          subtitle={savedPdf ? 'Hanya di perangkat ini · tidak ikut cadangan · ketuk untuk menghapus' : 'Belum ada. Ditawarkan setelah PDF berhasil dibuka.'}
          value={savedPdf ? String(savedPdf) : undefined}
          onPress={savedPdf ? onClearPdf : undefined}
        />
      </Group>

      <Group title="Data & cadangan">
        <ListRow icon="square.and.arrow.up" color={colors.income} title="Ekspor CSV" subtitle={`${allTx.length} transaksi · untuk Excel/Numbers`} onPress={() => guarded(() => exportCsv(allTx, lookup))} />
        <ListRow divider icon="arrow.clockwise" color="#075985" title="Buat cadangan terenkripsi" subtitle={busy ? 'Mengenkripsi…' : 'AES-256 + password · simpan ke iCloud Drive / Files'} onPress={onBackup} />
        <ListRow divider icon="square.and.arrow.down" color={colors.danger} title="Pulihkan dari cadangan" subtitle="Mengganti seluruh data" onPress={onRestore} />
      </Group>
      <Text style={[type.caption, { color: colors.textMuted }]}>
        Cadangan dienkripsi dengan password Anda; tanpa password file tidak bisa dibaca siapa pun, termasuk Anda. File CSV TIDAK terenkripsi. Foto struk tidak ikut dalam cadangan (tercadang lewat cadangan iCloud iPhone).
      </Text>

      <Group title="Profil">
        <ListRow icon="person.crop.circle" color={colors.textMuted} title="Nama panggilan" subtitle="Ditampilkan di Beranda" value={settings.displayName || 'Belum diisi'} onPress={onName} />
      </Group>

      <Text style={[type.caption, { color: colors.textMuted, textAlign: 'center' }]}>Arus 1.0 · Semua data tersimpan di iPhone ini.</Text>
    </ScrollView>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: spacing.sm }}>
      <GroupTitle>{title}</GroupTitle>
      <Card>{children}</Card>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.xl, paddingBottom: 48, gap: spacing.xl },
});
