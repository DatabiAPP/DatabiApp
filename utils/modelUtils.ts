import { Schema } from 'mongoose';

export function applyIdTransform(schema: Schema) {
  schema.set('toJSON', {
    virtuals: true,
    versionKey: false,
    transform: function (_doc: any, ret: any) {
      if (ret && ret._id) {
        (ret as any).id = ret._id;
        delete (ret as any)._id;
      }
      return ret;
    }
  });
}
