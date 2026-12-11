export type AffiliateProduct = {
  id: string;
  title: string;
  description: string;
  image_url: string | null;
  affiliate_url: string;
  merchant: string;
  category: string;
  button_text: string;
  featured: boolean;
  active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};
