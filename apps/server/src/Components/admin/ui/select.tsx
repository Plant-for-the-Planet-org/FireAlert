import * as React from 'react';
import {cn} from '../lib/utils';

/** The browser's own select, in the same style as Input. */
function Select({className, ...props}: React.ComponentProps<'select'>) {
  return (
    <select
      className={cn(
        'h-9 min-w-0 rounded-md border border-solid border-input bg-card px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}

export {Select};
