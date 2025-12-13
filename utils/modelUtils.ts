import { Schema } from 'mongoose';
import { decrypt } from './encryptationUtils.ts';

export function externalBdTransformer(schema: Schema) {
  schema.set('toJSON', {
    virtuals: true,
    versionKey: false,
    transform: function (_doc: any, ret: any) {
      // Desencriptar endpointUrl si existe
      if (ret && ret.endpointUrl) {
        ret.endpointUrl = decrypt(ret.endpointUrl);
      }
      // Transformar _id a id
      if (ret && ret._id) {
        ret.id = ret._id;
        delete ret._id;
      }
      return ret;
    },
  });
}
