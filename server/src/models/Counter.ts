import mongoose, { Model, Schema } from 'mongoose';

// Simple, self-contained auto-increment backing collection. Replaces the
// unmaintained `mongoose-sequence` plugin (incompatible with Mongoose 9's
// save-hook convention). Each document holds the last-issued value for one
// named sequence (e.g. "animalId").
export interface ICounter {
  _id: string;
  seq: number;
}

const CounterSchema = new Schema<ICounter>({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 }
});

const Counter: Model<ICounter> = mongoose.model<ICounter>('Counter', CounterSchema);

// Atomically increments and returns the next value for the named sequence,
// creating it on first use. Safe under concurrent saves (single findAndModify).
export async function nextSequence(name: string): Promise<number> {
  const doc = await Counter.findByIdAndUpdate(
    name,
    { $inc: { seq: 1 } },
    { returnDocument: 'after', upsert: true }
  );
  return doc!.seq;
}

export default Counter;
