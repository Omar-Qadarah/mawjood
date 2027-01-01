import BarcodeFormat from '@zxing/library/esm/core/BarcodeFormat.js';
import BinaryBitmap from '@zxing/library/esm/core/BinaryBitmap.js';
import DecodeHintType from '@zxing/library/esm/core/DecodeHintType.js';
import HybridBinarizer from '@zxing/library/esm/core/common/HybridBinarizer.js';
import MultiFormatOneDReader from '@zxing/library/esm/core/oned/MultiFormatOneDReader.js';
import DataMatrixReader from '@zxing/library/esm/core/datamatrix/DataMatrixReader.js';
import RGBLuminanceSource from '@zxing/library/esm/core/RGBLuminanceSource.js';

export function createDecoder() {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [
        BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A,
        BarcodeFormat.CODE_128, BarcodeFormat.ITF,
    ]]]);
    const linear = new MultiFormatOneDReader(hints);
    const matrix = new DataMatrixReader();
    return video => {
        if (video.readyState < 2) return;
        const width = Math.min(960, video.videoWidth);
        const height = Math.round(video.videoHeight * width / video.videoWidth);
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
        }
        context.drawImage(video, 0, 0, width, height);
        const pixels = context.getImageData(0, 0, width, height).data;
        const source = new RGBLuminanceSource(new Int32Array(pixels.buffer), width, height);
        const bitmap = new BinaryBitmap(new HybridBinarizer(source));
        for (const reader of [linear, matrix]) {
            try {
                return reader.decode(bitmap, hints).getText();
            } catch {
                // Try the other format or wait for the next frame.
            }
        }
    };
}

