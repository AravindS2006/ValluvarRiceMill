import { describe, expect, it } from 'vitest';
import { business, products, ui } from '../data/site';
import { bagsFor, cookingFor, emailLink } from './enquiry';
import { productWhatsapp } from './contact';

describe('upgrade tools and printed bag details', () => {
  it('rounds partial bags up and converts tonnes', () => {
    expect(bagsFor(1000, 'kg', 26)).toEqual({ bags: 39, totalKg: 1014 });
    expect(bagsFor(1, 'tonnes', 25)).toEqual({ bags: 40, totalKg: 1000 });
    expect(bagsFor(52, 'kg', 26)).toEqual({ bags: 2, totalKg: 52 });
    for (const bad of [0, -5, Number.NaN, Infinity]) expect(bagsFor(bad, 'kg', 26).bags).toBe(0);
  });
  it('scales the bag’s 1 : 2 cooking ratio and clamps people', () => {
    expect(cookingFor(4)).toEqual({ people: 4, rice: 2, water: 4 });
    expect(cookingFor(3)).toEqual({ people: 3, rice: 1.5, water: 3 });
    expect(cookingFor(0).people).toBe(1);
    expect(cookingFor(99).people).toBe(40);
  });
  it('builds an encoded mailto link and rejects invalid addresses', () => {
    const url = emailLink(business.email, 'Valluvar — Wholesale enquiry', 'Rice: 26 kg & more');
    expect(url).toMatch(/^mailto:valluvarbrand@gmail\.com\?subject=/);
    expect(decodeURIComponent(url!.split('body=')[1])).toBe('Rice: 26 kg & more');
    expect(emailLink('', 's', 'b')).toBeNull();
  });
  it('carries the contact details printed on the bag', () => {
    expect(business.landline).toBe('+914258221343');
    expect(business.mobile).toBe('+919443221343');
    expect(business.postalCode).toBe('638673');
    expect(business.certification).toBe('ISO 9001:2008');
    expect(products.filter(p => p.flagship).map(p => p.packKg)).toEqual([26]);
    expect(Object.keys(ui.en).sort()).toEqual(Object.keys(ui.ta).sort());
  });
  it('opens product-specific WhatsApp messages and uses the full uncropped poster for 26 kg', () => {
    const url = new URL(productWhatsapp('boiled', 'en')!);
    expect(url.pathname).toBe('/917373566676');
    expect(url.searchParams.get('text')).toContain('Special Agmark Rajabogam (26 kg bag)');
    expect(new URL(productWhatsapp('rajabogam', 'ta')!).searchParams.get('text')).toContain('25 கிலோ');
    const flagship = products.find(p => p.flagship)!;
    expect(flagship.image).toBe('/media/products/rajabogam-26kg-poster.webp');
    expect([flagship.imageWidth, flagship.imageHeight]).toEqual([896, 1200]);
  });
});
