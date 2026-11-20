import mongoose, { Schema, type Model } from 'mongoose';
import type { Country } from '@ikxvxn/databi-sharedtypes';

const CountrySchema = new Schema<Country>(
  {
    code: { type: String, required: true, uppercase: true, trim: true, unique: true },
    name: { type: String, required: true, trim: true },
    active: { type: Boolean, required: true, default: true, index: true },
    sortOrder: { type: Number, required: true, default: 0 },
  },
  {
    timestamps: true,
    collection: 'countries',
    versionKey: false,
  }
);

const CountryModel: Model<Country> =
  (mongoose.models?.Country as Model<Country> | undefined) ||
  mongoose.model<Country>('Country', CountrySchema);

export default CountryModel;
