import { unlockPdf, type AskReason } from './pdfPasswords';

const PW = '01011990';
const opener = () => {
  const tried: (string | null)[] = [];
  const open = async (p: string | null) => {
    tried.push(p);
    return { locked: p !== PW, text: p === PW ? 'isi' : '' };
  };
  return { open, tried };
};

describe('membuka PDF berpassword', () => {
  it('PDF tanpa password langsung terbuka', async () => {
    const r = await unlockPdf(async () => ({ locked: false }), [], async () => fail('tidak boleh bertanya'));
    expect(r).toMatchObject({ typed: null, usedSaved: false, result: { locked: false } });
  });

  it('password tersimpan dicoba otomatis tanpa bertanya', async () => {
    const { open, tried } = opener();
    const ask = jest.fn();
    const r = await unlockPdf(open, ['lama', PW], ask);
    expect(r).toMatchObject({ usedSaved: true, typed: null });
    expect(tried).toEqual([null, 'lama', PW]);
    expect(ask).not.toHaveBeenCalled();
  });

  it('password tersimpan tidak cocok → bertanya dengan alasan yang jelas', async () => {
    const { open } = opener();
    const reasons: AskReason[] = [];
    const r = await unlockPdf(open, ['lama'], async (why) => (reasons.push(why), PW));
    expect(reasons).toEqual(['saved-failed']);
    expect(r).toMatchObject({ typed: PW, usedSaved: false });
  });

  it('spasi terbawa di awal/akhir tetap berhasil, yang disimpan versi bersih', async () => {
    const { open } = opener();
    const r = await unlockPdf(open, [], async () => ` ${PW} `);
    expect(r?.typed).toBe(PW);
  });

  it('salah 3 kali → tetap terkunci; batal → null', async () => {
    const { open } = opener();
    const reasons: AskReason[] = [];
    const r = await unlockPdf(open, [], async (why) => (reasons.push(why), 'salah'));
    expect(reasons).toEqual(['locked', 'wrong', 'wrong']);
    expect(r).toMatchObject({ typed: null, result: { locked: true } });
    expect(await unlockPdf(open, [], async () => null)).toBeNull();
  });
});
