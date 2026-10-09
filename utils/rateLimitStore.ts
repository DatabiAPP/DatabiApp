import mongoose from 'mongoose';
import type { ClientRateLimitInfo, Options, Store } from 'express-rate-limit';

interface CounterDoc {
  _id: string;
  hits: number;
  expiresAt: Date;
}

const DUPLICATE_KEY_ERROR = 11000;

// Almacén de contadores para express-rate-limit respaldado por MongoDB.
//
// El almacén por defecto vive en la memoria de cada proceso. En Vercel cada instancia serverless
// tiene la suya y se pierde en cada arranque en frío, así que un atacante repartido entre
// instancias casi nunca llegaría al límite. Aquí el contador es compartido.
//
// - Atómico: un único findOneAndUpdate con pipeline incrementa o reinicia la ventana, sin
//   condiciones de carrera entre instancias.
// - No depende del TTL: si la ventana expiró, el mismo update reinicia el contador. El índice TTL
//   solo limpia documentos viejos.
export class MongoRateLimitStore implements Store {
  readonly localKeys = false;
  readonly prefix: string;
  private windowMs = 60_000;
  private indexReady: Promise<unknown> | null = null;

  constructor(
    name: string,
    private readonly collectionName = 'rate_limits'
  ) {
    this.prefix = `${name}:`;
  }

  init(options: Options): void {
    this.windowMs = options.windowMs;
  }

  private collection() {
    return mongoose.connection.collection<CounterDoc>(this.collectionName);
  }

  private ensureIndex(): Promise<unknown> {
    this.indexReady ??= this.collection()
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
      .catch(error => {
        this.indexReady = null; // reintentar en la próxima petición
        throw error;
      });
    return this.indexReady;
  }

  async increment(key: string): Promise<ClientRateLimitInfo> {
    await this.ensureIndex();
    const _id = this.prefix + key;

    const run = () => {
      const now = new Date();
      const newExpiry = new Date(now.getTime() + this.windowMs);
      const windowActive = { $gt: [{ $ifNull: ['$expiresAt', new Date(0)] }, now] };
      return this.collection().findOneAndUpdate(
        { _id },
        [
          {
            $set: {
              hits: { $cond: [windowActive, { $add: [{ $ifNull: ['$hits', 0] }, 1] }, 1] },
              expiresAt: { $cond: [windowActive, '$expiresAt', newExpiry] },
            },
          },
        ],
        { upsert: true, returnDocument: 'after' }
      );
    };

    let result: unknown;
    try {
      result = await run();
    } catch (error) {
      // Dos instancias insertando la misma clave a la vez: la segunda actualiza la existente.
      if ((error as { code?: number }).code !== DUPLICATE_KEY_ERROR) throw error;
      result = await run();
    }

    const doc = ((result as { value?: CounterDoc } | null)?.value ?? result) as CounterDoc;
    return { totalHits: doc.hits, resetTime: doc.expiresAt };
  }

  async get(key: string): Promise<ClientRateLimitInfo | undefined> {
    const doc = await this.collection().findOne({ _id: this.prefix + key });
    if (!doc || doc.expiresAt <= new Date()) return undefined;
    return { totalHits: doc.hits, resetTime: doc.expiresAt };
  }

  async decrement(key: string): Promise<void> {
    await this.collection().updateOne(
      { _id: this.prefix + key, hits: { $gt: 0 } },
      { $inc: { hits: -1 } }
    );
  }

  async resetKey(key: string): Promise<void> {
    await this.collection().deleteOne({ _id: this.prefix + key });
  }

  async resetAll(): Promise<void> {
    const escaped = this.prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    await this.collection().deleteMany({ _id: { $regex: `^${escaped}` } });
  }
}
