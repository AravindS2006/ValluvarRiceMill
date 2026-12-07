import { business, products, ui, type Locale } from '../data/site';
import { copy } from '../data/copy';
import { whatsappLink } from './enquiry';

export const salesWhatsapp = (locale: Locale) => whatsappLink(business.whatsapp, ui[locale].quickMessage);
export const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${business.map.latitude},${business.map.longitude}`)}`;
export const mapEmbedUrl = (locale: Locale) => `https://maps.google.com/maps?q=${business.map.latitude},${business.map.longitude}&z=16&hl=${locale}&output=embed`;
/** WhatsApp link with a product-specific opening message. */
export const productWhatsapp = (id: string, locale: Locale, packKg?: number) => {
  const product = products.find(p => p.id === id);
  if (!product) return salesWhatsapp(locale);
  return whatsappLink(business.whatsapp, copy[locale].range.whatsappMessage(product.name[locale], packKg ?? product.packKg));
};
