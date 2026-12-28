import {env} from '../../env.mjs';

/** On in development. Anywhere else it needs ADMIN_FIRE_TESTS=true. */
export const fireTestsEnabled = (): boolean =>
  env.ADMIN_FIRE_TESTS ?? env.NODE_ENV === 'development';
