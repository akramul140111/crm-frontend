import type { ReviewState } from './review-status';

export interface ReviewRecord {
  name: string;
  version: string;
  owner: string;
  state: ReviewState;
  accessibility: string;
  evidence: string[];
}

/** Source of truth for the in-product component review catalogue. */
export const reviewCatalogue: ReviewRecord[] = [
  {
    name: 'Button',
    version: '1.0.0',
    owner: 'Frontend platform',
    state: 'approved',
    accessibility: 'Visible focus, disabled state, and accessible loading indicator.',
    evidence: ['Keyboard interaction checked', 'WCAG AA contrast tokens'],
  },
  {
    name: 'Field',
    version: '1.0.0',
    owner: 'Frontend platform',
    state: 'reviewing',
    accessibility: 'Label and hint are supported; error association is the next review item.',
    evidence: ['Manual form review required'],
  },
  {
    name: 'Table',
    version: '1.0.0',
    owner: 'Frontend platform',
    state: 'reviewing',
    accessibility: 'Semantic table structure and responsive overflow are provided.',
    evidence: ['Keyboard sort and pagination review required'],
  },
  {
    name: 'Modal',
    version: '1.0.0',
    owner: 'Frontend platform',
    state: 'reviewing',
    accessibility: 'Uses native dialog for modal focus and Escape behavior.',
    evidence: ['Screen-reader title and close-flow review required'],
  },
];
