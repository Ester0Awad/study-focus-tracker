// Command-line option checks shared by the summary, CSV export and dashboard scripts.

/**
 * Find the first option that isn't in `flags` or `withValue`, or undefined if all are known.
 * Options in `withValue` take the next argument as their value, so that one is skipped.
 */
export function unknownOption(args, { flags = [], withValue = [] }) {
  for (let i = 0; i < args.length; i++) {
    if (withValue.includes(args[i])) i++;
    else if (!flags.includes(args[i])) return args[i];
  }
  return undefined;
}
