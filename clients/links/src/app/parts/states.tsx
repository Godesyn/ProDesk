import { LoadError } from '@shared/components/prodesk/states';

/** `what` goes in "Something went wrong loading …". */
export const SmallError = (props: { what: string; onRetry: () => void }) => (
  <LoadError {...props}>Your codes are still working for everyone who scans them.</LoadError>
);
