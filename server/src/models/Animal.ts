import mongoose, { Model, Schema } from 'mongoose';
import { nextSequence } from './Counter';


export interface IAnimal {
    _id: mongoose.Types.ObjectId,
    name: string,
    species: string,
    breed: string,
    age: number,
    description: string,
    temperament: string,
    healthInfo: string,
    images?: string[],
    thumbnail?: string,
    available: boolean,
    createdAt: Date
    animalId: number
}

const AnimalSchema = new Schema<IAnimal>({
    name: { type: String, required: true },
    species: { type: String, required: true },
    breed: { type: String, required: true },
    age: { type: Number, required: true },
    description: { type: String, required: true },
    temperament: { type: String, required: true },
    healthInfo: { type: String, required: true },
    images: [{ type: String }],
    thumbnail: { type: String },
    available: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now },
    animalId: { type: Number, index: true }
});

AnimalSchema.pre('save', async function() {
    if (this.isNew && (this.animalId === undefined || this.animalId === null)) {
        this.animalId = await nextSequence('animalId');
    }
});

export const Animal: Model<IAnimal> = mongoose.model<IAnimal>('Animal', AnimalSchema);