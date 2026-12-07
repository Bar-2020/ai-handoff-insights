import type { ReactNode } from 'react';

export interface CardProps {
  title: string;
  subtitle?: ReactNode;
  /** Buttons or links at the top right. */
  actions?: ReactNode;
  /** The same data as a table. When given, the card offers a Chart / Table switch. */
  table?: () => ReactNode;
  /** Dims the content while newer data loads, without a layout jump. */
  stale?: boolean;
  className?: string;
  children: ReactNode;
}
