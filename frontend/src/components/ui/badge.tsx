import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] border',
  {
    variants: {
      variant: {
        default: 'bg-[#F6F2EB] text-[#514238] border-[#E8DFD1]',
        gold: 'bg-[#C4A16A]/15 text-[#8A6A36] border-[#C4A16A]/40',
        success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        warning: 'bg-amber-50 text-amber-800 border-amber-200',
        danger: 'bg-rose-50 text-rose-800 border-rose-200',
        dark: 'bg-[#292522] text-white border-[#292522]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse bg-[#E8DFD1]/70', className)} />;
}
