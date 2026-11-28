import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap text-xs font-medium uppercase tracking-[0.16em] transition-all duration-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C4A16A] disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-[#C4A16A] text-white hover:bg-[#A4824E] shadow-subtle',
        dark: 'bg-[#292522] text-white hover:bg-[#514238] shadow-subtle',
        outline: 'border border-[#C4A16A] bg-transparent text-[#292522] hover:bg-[#C4A16A] hover:text-white',
        outlineLight: 'border border-[#C4A16A]/80 bg-transparent text-white hover:bg-[#C4A16A] hover:text-white',
        ghost: 'text-[#292522] hover:bg-[#E8DFD1]/60',
        destructive: 'bg-[#8E3B33] text-white hover:bg-[#732D26]',
      },
      size: {
        default: 'h-10 px-6 py-2',
        sm: 'h-8 px-4 text-[11px]',
        lg: 'h-12 px-8 text-xs',
        icon: 'h-9 w-9 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  }
);
Button.displayName = 'Button';
