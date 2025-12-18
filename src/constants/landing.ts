export interface TestimonialAuthor {
  name: string;
  avatar: string;
  key: string;
}

export const TESTIMONIAL_AUTHORS: TestimonialAuthor[] = [
  { name: 'Tasha Williams', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=tasha', key: 'tasha' },
  { name: 'Ali Rahman', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=ali', key: 'ali' },
  { name: 'Mike Chen', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=mike', key: 'mike' },
  { name: 'Jennifer Moore', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=jennifer', key: 'jennifer' },
  { name: 'Brandon Torres', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=brandon', key: 'brandon' },
  { name: 'Kevin Anderson', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=kevin', key: 'kevin' },
  { name: 'Leo Martinez', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=leo', key: 'leo' },
  { name: 'Sahil Patel', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=sahil', key: 'sahil' },
  { name: 'Nia Jackson', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=nia', key: 'nia' },
  { name: 'Marina Rodriguez', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=marina', key: 'marina' },
];

export interface PricingPlan {
  id: 'beginner' | 'pro' | 'premium';
  monthlyPrice: number;
  annualPrice: number;
  popular: boolean;
  icon: 'user' | 'star' | 'crown';
  features: {
    aiVideos: number;
    exportMinutes: number;
    voiceMinutes: number;
    aiImages: number;
  };
}

export const PRICING_PLANS: PricingPlan[] = [
  { id: 'beginner', monthlyPrice: 24.99, annualPrice: 150, popular: false, icon: 'user', features: { aiVideos: 50, exportMinutes: 40, voiceMinutes: 30, aiImages: 100 } },
  { id: 'pro', monthlyPrice: 49.99, annualPrice: 300, popular: true, icon: 'star', features: { aiVideos: 150, exportMinutes: 120, voiceMinutes: 120, aiImages: 300 } },
  { id: 'premium', monthlyPrice: 89.99, annualPrice: 540, popular: false, icon: 'crown', features: { aiVideos: 250, exportMinutes: 180, voiceMinutes: 180, aiImages: 500 } },
];

export const duplicateArray = <T,>(arr: T[]): T[] => [...arr, ...arr, ...arr];
