import mongoose, { Model, Schema } from 'mongoose';
import { nextSequence } from './Counter';


export interface INews {
  _id: mongoose.Types.ObjectId;
  title: string;
  content: string;
  date: Date;
  newsId: number;
}

const NewsSchema: Schema<INews> = new mongoose.Schema({
  title: { type: String, required: true, unique: true },
  content: { type: String, required: true },
  date: { type: Date, default: Date.now },
  newsId: { type: Number, index: true }
}, { timestamps: true });

NewsSchema.pre('save', async function() {
  if (this.isNew && (this.newsId === undefined || this.newsId === null)) {
    this.newsId = await nextSequence('newsId');
  }
});

export const News: Model<INews> = mongoose.model<INews>('News', NewsSchema);