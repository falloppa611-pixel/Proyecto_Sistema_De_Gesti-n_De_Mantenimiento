import { Priority } from '../../../shared/domain/priority';

export interface Category {
  id: number;
  name: string;
  subcategory: string;
  specialty: string;
  defaultPriority: Priority;
}
