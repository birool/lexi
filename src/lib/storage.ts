// src\lib\storage.ts
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export class UploadError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export interface PutOptions {
  maxBytes: number;
  magic?: string;
}

/**
 * File storage abstraction. The database stores only `storageKey`.
 * To move to S3 / R2 later, write another class with the same methods.
 */
export interface FileStorage {
  put(key: string, stream: Readable, opts: PutOptions): Promise<{ size: number; sha256: string }>;
  move(from: string, to: string): Promise<void>;
  open(key: string, range?: { start: number; end: number }): Readable;
  size(key: string): Promise<number>;
  delete(key: string): Promise<void>;
}

const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9/_.-]*$/;

export class LocalDiskStorage implements FileStorage {
  private root: string;
  constructor(root: string) {
    this.root = path.resolve(root);
  }

  private resolve(key: string): string {
    if (!KEY_RE.test(key) || key.includes('..')) throw new Error('Invalid storage key');
    const full = path.resolve(this.root, key);
    if (!full.startsWith(this.root + path.sep)) throw new Error('Invalid storage key');
    return full;
  }

  async put(key: string, stream: Readable, opts: PutOptions) {
    const file = this.resolve(key);
    await fs.mkdir(path.dirname(file), { recursive: true });
    const hash = createHash('sha256');
    let size = 0;
    let first = true;
    const guard = new Transform({
      transform(chunk: Buffer, _enc, cb) {
        if (first) {
          first = false;
          if (opts.magic && !chunk.subarray(0, opts.magic.length).toString('latin1').startsWith(opts.magic)) {
            return cb(new UploadError('That file is not a PDF', 415));
          }
        }
        size += chunk.length;
        if (size > opts.maxBytes) {
          return cb(new UploadError(`File is larger than ${Math.round(opts.maxBytes / 1048576)} MB`, 413));
        }
        hash.update(chunk);
        cb(null, chunk);
      },
    });
    await pipeline(stream, guard, createWriteStream(file, { flags: 'wx' }));
    if (size === 0) throw new UploadError('The file is empty', 400);
    return { size, sha256: hash.digest('hex') };
  }

  async move(from: string, to: string) {
    const dst = this.resolve(to);
    await fs.mkdir(path.dirname(dst), { recursive: true });
    await fs.rename(this.resolve(from), dst);
  }

  open(key: string, range?: { start: number; end: number }) {
    return createReadStream(this.resolve(key), range);
  }

  async size(key: string) {
    return (await fs.stat(this.resolve(key))).size;
  }

  async delete(key: string) {
    await fs.rm(this.resolve(key), { force: true });
  }
}

export const storage: FileStorage = new LocalDiskStorage(process.env.STORAGE_DIR || './storage');
export const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB || 150);
