import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

const stackedRows = [
  'max-md:[&_thead]:sr-only max-md:[&_table]:block max-md:[&_tbody]:block',
  'max-md:[&_tr]:block max-md:[&_tr]:border-t max-md:[&_tr]:py-2',
  'max-md:[&_td]:flex max-md:[&_td]:items-center max-md:[&_td]:justify-between max-md:[&_td]:gap-4',
  'max-md:[&_td]:border-0 max-md:[&_td]:py-1.5 max-md:[&_td]:text-right max-md:[&_td]:break-all',
  'max-md:[&_td]:before:shrink-0 max-md:[&_td]:before:text-left max-md:[&_td]:before:text-xs',
  'max-md:[&_td]:before:font-bold max-md:[&_td]:before:text-muted-foreground max-md:[&_td]:before:content-[attr(data-label)]',
].join(' ')

/** Scrolls horizontally inside its container on small screens instead of breaking the page. */
export function Table({
  className,
  stacked,
  ...props
}: HTMLAttributes<HTMLTableElement> & {
  /** On phones, show each row as a block of "label: value" lines. Give every Td a data-label. */
  stacked?: boolean
}) {
  return (
    <div className={cn('relative overflow-x-auto rounded-lg border bg-card', stacked && stackedRows)}>
      <table className={cn('w-full text-left text-sm', className)} {...props} />
    </div>
  )
}
export function Th({ className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      scope="col"
      className={cn(
        'bg-surface px-4 py-3 text-xs font-bold tracking-wide text-muted-foreground uppercase',
        className,
      )}
      {...props}
    />
  )
}
export function Td({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn('border-t px-4 py-3 align-middle', className)} {...props} />
}
