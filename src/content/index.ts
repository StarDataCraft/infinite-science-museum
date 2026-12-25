import type { ExhibitId } from '../engine/record';
import type { Specs } from '../engine/params';
import { banditSpecs } from '../models/bandit';
import { infoSpecs } from '../models/information';
import { pendulumSpecs } from '../models/pendulum';
import { chaos } from './chaos';
import { exploration } from './exploration';
import { information } from './information';

export const EXHIBITS = { chaos, information, exploration } as const;
export const EXHIBIT_IDS: ExhibitId[] = ['chaos', 'information', 'exploration'];
export const SPECS: Record<ExhibitId, Specs> = { chaos: pendulumSpecs, information: infoSpecs, exploration: banditSpecs };
