import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { brotliCompress, constants, gzip } from 'node:zlib';
import { promisify } from 'node:util';

const brotli = promisify(brotliCompress);
const deflate = promisify(gzip);

export default function compressedAssets() {
    return {
        name: 'compressed-assets',
        apply: 'build',
        async writeBundle({ dir }, bundle) {
            await Promise.all(Object.values(bundle).map(async asset => {
                if (!/\.(js|css)$/.test(asset.fileName)) return;
                const source = Buffer.from(asset.type === 'chunk' ? asset.code : asset.source);
                if (source.length < 1024) return;
                const file = join(dir, asset.fileName);
                const [br, gz] = await Promise.all([
                    brotli(source, { params: {
                        [constants.BROTLI_PARAM_QUALITY]: 11,
                        [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
                    } }),
                    deflate(source, { level: 9 }),
                ]);
                if (br.length < source.length) await writeFile(file + '.br', br);
                if (gz.length < source.length) await writeFile(file + '.gz', gz);
            }));
        },
    };
}
