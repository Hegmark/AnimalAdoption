import mongoose, { Model, Schema } from 'mongoose';
import { nextSequence } from './Counter';


export interface IAdoptionRequest {
    _id: mongoose.Types.ObjectId,
    animalId: mongoose.Types.ObjectId,
    userId: mongoose.Types.ObjectId,
    status: 'pending' | 'approved' | 'rejected',
    message: string,
    adoptionDate: Date,
    createdAt: Date,
    adReId: number
}

const AdoptionRequestSchema = new Schema<IAdoptionRequest>({
    animalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Animal', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
        type: String,
        enum: ['pending', 'approved', 'rejected'],
        default: 'pending',
        required: true
    },
    message: { type: String, required: true },
    adoptionDate: { type: Date, required: true },
    createdAt: { type: Date, default: Date.now },
    adReId: { type: Number, index: true }
});

AdoptionRequestSchema.pre('save', async function() {
    if (this.isNew && (this.adReId === undefined || this.adReId === null)) {
        this.adReId = await nextSequence('adReId');
    }
});

export const AdoptionRequest: Model<IAdoptionRequest> = mongoose.model<IAdoptionRequest>('AdoptionRequest', AdoptionRequestSchema);