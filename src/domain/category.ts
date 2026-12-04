import { Priority } from './incident';

export interface Category {
  id: number;
  name: string;
  subcategory: string;
  specialty: string;
  defaultPriority: Priority;
}
