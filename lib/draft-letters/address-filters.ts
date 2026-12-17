import type { AddressBlockRecord } from '@/lib/draft-letters/types';

export const ALL_FILTER = '__all__';

export interface AddressCascadeFilters {
  authorityCategory: string;
  organisation: string;
  department: string;
  office: string;
  designation: string;
  search: string;
}

export function distinctSorted(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );
}

export function filterAddressBlocks(
  blocks: AddressBlockRecord[],
  filters: AddressCascadeFilters,
): AddressBlockRecord[] {
  const q = filters.search.trim().toLowerCase();
  return blocks.filter((b) => {
    if (
      filters.authorityCategory !== ALL_FILTER &&
      b.authorityCategory !== filters.authorityCategory
    ) {
      return false;
    }
    if (
      filters.organisation !== ALL_FILTER &&
      b.organisation !== filters.organisation
    ) {
      return false;
    }
    if (
      filters.department !== ALL_FILTER &&
      b.department !== filters.department
    ) {
      return false;
    }
    if (filters.office !== ALL_FILTER && b.office !== filters.office) {
      return false;
    }
    if (
      filters.designation !== ALL_FILTER &&
      b.designation !== filters.designation
    ) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      b.authorityCategory,
      b.organisation,
      b.department,
      b.office,
      b.designation,
      b.officerName,
      b.addressMr,
      b.addressEn,
      b.addressHi,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function optionsForLevel(
  blocks: AddressBlockRecord[],
  filters: AddressCascadeFilters,
  level: keyof Omit<AddressCascadeFilters, 'search'>,
): string[] {
  const partial: AddressCascadeFilters = { ...filters, [level]: ALL_FILTER };
  const pool = filterAddressBlocks(blocks, partial);
  return distinctSorted(pool.map((b) => b[level]));
}

export function addressTextForLanguage(
  block: AddressBlockRecord,
  language: 'mr' | 'en' | 'hi',
): string {
  if (language === 'en') return block.addressEn;
  if (language === 'hi') return block.addressHi;
  return block.addressMr;
}