import { Schema } from 'mongoose';

/**
 * Apply a common toJSON transform to a schema: map _id -> id and remove __v.
 * Use this helper to keep transform logic consistent across models.
 */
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
