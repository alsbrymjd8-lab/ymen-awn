export type ServiceCategoryId =
  | 'painter'
  | 'tiler'
  | 'cleaner'
  | 'glass_aluminum'
  | 'debris_removal'
  | 'contractor'
  | 'plumber'
  | 'electrician'
  | 'other';

export interface ServiceCategory {
  id: ServiceCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  iconName:
    | 'Paintbrush'
    | 'Grid2x2'
    | 'Sparkles'
    | 'PanelTop'
    | 'Trash2'
    | 'HardHat'
    | 'Wrench'
    | 'Zap'
    | 'MoreHorizontal';
}

export type OrderStatus = 'new' | 'assigned' | 'completed' | 'cancelled';
export type PreferredTime = 'اليوم' | 'غداً' | 'خلال هذا الأسبوع';

export interface ServiceOrder {
  id: string;
  profession: ServiceCategoryId;
  location: string;
  description: string;
  image?: string;
  preferredTime: PreferredTime;
  customerName: string;
  customerWhatsapp: string;
  status: OrderStatus;
  assignedWorkerId?: string;
  commissionAmount?: number;
  commissionPaid: boolean;
  createdAt: string;
}

export type WorkerStatus = 'pending' | 'verified' | 'suspended';

export interface Worker {
  id: string;
  fullName: string;
  profession: ServiceCategoryId;
  extraSkills?: string;
  experienceYears: number;
  location: string;
  whatsapp: string;
  idCardImage?: string;
  portfolioImages: string[];
  status: WorkerStatus;
  internalNotes?: string;
  internalRating?: number;
  createdAt: string;
}

export interface PlatformSettings {
  adminWhatsapp: string;
  apkDownloadUrl: string;
  adminPassword: string;
}

export interface CreateOrderInput {
  profession: ServiceCategoryId;
  location: string;
  description: string;
  image?: string;
  preferredTime: PreferredTime;
  customerName: string;
  customerWhatsapp: string;
}

export interface CreateWorkerInput {
  fullName: string;
  profession: ServiceCategoryId;
  extraSkills?: string;
  experienceYears: number;
  location: string;
  whatsapp: string;
  idCardImage?: string;
  portfolioImages: string[];
}
