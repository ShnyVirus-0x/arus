import TextRecognition from '@react-native-ml-kit/text-recognition';

import { groupIntoRows, type OcrLine } from '@/features/import/ocrRows';

/** OCR di perangkat (Google ML Kit, model Latin). Tidak ada gambar yang dikirim ke internet. */
export async function recognizeLines(imageUri: string): Promise<string[]> {
  const result = await TextRecognition.recognize(imageUri);
  const lines: OcrLine[] = result.blocks.flatMap((block) => block.lines.map((line) => ({ text: line.text, frame: line.frame })));
  return groupIntoRows(lines);
}
