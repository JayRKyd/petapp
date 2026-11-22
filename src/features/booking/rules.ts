/**
 * Pet sizes, and helpers over the services list. The services themselves
 * (names, prices, durations) live in the settings table and come to the
 * screens with the page data, so the owner can change them without code.
 */
export const SIZES = [
  { value: 'small', label: 'Small', hint: 'under 25 lb' },
  { value: 'medium', label: 'Medium', hint: '25 to 50 lb' },
  { value: 'large', label: 'Large', hint: 'over 50 lb' },
] as const;

export type Size = (typeof SIZES)[number]['value'];

export interface Service {
  id: string;
  name: string;
  description: string;
  price: Record<Size, number>;
  /** Minutes on the calendar. */
  minutes: Record<Size, number>;
}

export function serviceById(services: Service[], id: string): Service | null {
  return services.find((s) => s.id === id) ?? null;
}

export function sizeLabel(size: Size): string {
  return SIZES.find((s) => s.value === size)?.label ?? size;
}
