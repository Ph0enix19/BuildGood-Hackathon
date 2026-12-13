import { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatOneDReader, RGBLuminanceSource } from "@zxing/library";
import { Barcode } from "../../src/contracts";

// UPC-A has the same bars as EAN-13 with a leading zero. Let the shopper
// confirm the printed length instead of silently dropping a digit.
const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8]]]);
const reader = new MultiFormatOneDReader(hints);

export function decodeFrame({ data, width, height }: Pick<ImageData, "data" | "width" | "height">) {
  const gray = new Uint8ClampedArray(width * height);
  for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
    gray[i] = (data[j] + 2 * data[j + 1] + data[j + 2]) >> 2;
  }
  const image = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(gray, width, height)));
  try {
    return Barcode.safeParse(reader.decode(image, hints).getText()).data;
  } catch {
    return undefined; // Most frames do not have a complete, focused barcode.
  } finally {
    reader.reset();
  }
}
