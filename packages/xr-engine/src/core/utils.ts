/**
 * Delays execution for a given number of milliseconds.
 * @param ms delay in milliseconds.
 * - If 0 or negative, delays until next animation frame.
 */
export function delay(ms: number = 0): Promise<void> {
  if (ms <= 0) {
    return new Promise<void>(
      (resolve) => window.requestAnimationFrame(() => resolve()),
    );
  }
  return new Promise<void>(
    (resolve) => window.setTimeout(() => resolve(), ms),
  );
}

/**
 * Converts an unknown object into an Error instance.
 * @param ex The unknown object to convert into an actual error
 * @param unknownMessage Message to use when the unknown object cannot provide any useful information
 */
export function unknownToError(ex: unknown, unknownMessage: string = "Unknown error"): Error {
  if (ex instanceof Error) {
    return ex;
  }
  if (ex == null) {
    return new Error(unknownMessage);
  }
  if (typeof ex === "string") {
    return new Error(ex);
  }
  if (typeof ex === "object") {
    if ("message" in ex) {
      return new Error((ex as any).message);
    }
    return new Error(ex.toString());
  }
  return new Error(unknownMessage);
}

export function assertNever(value: never): never {
  throw new Error(`Unexpected value: ${value}`);
}

/**
 * Konverts a byte size into a human-readable string with appropriate units.
 * @param bytes number of bytes
 */
export function humanReadableSize(bytes: number): string {
  const units = ["B", "KB", "MB", "GB", "TB", "PB", "EB", "ZB", "YB"];
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  let unitIndex = 0;
  while (bytes >= 1024 && unitIndex < units.length - 1) {
    // eslint-disable-next-line no-param-reassign
    bytes /= 1024;
    unitIndex++;
  }
  return `${bytes.toFixed(1)} ${units[unitIndex]}`;
}

/**
 * Resolves a path relative to the `relativeTo` path.
 *
 * It handles absolute and relative paths, normalizes segments like ".." and ".",
 * and ensures the result is always an absolute path starting with a slash and
 * does not end with a slash (unless it's the root directory "/").
 *
 * It fails, when
 * - the `relativeTo` path is not absolute (does not start with a slash)
 * - the `path` contains invalid segments like ".." that would go above the root directory
 * - any segment in `relativeTo` or `path` contains leading or trailing whitespace
 * @param relativeTo Current working directory, must start with a slash
 * @param path Path to resolve, may be absolute or relative to cwd.
 */
export function resolvePath(relativeTo: string, path: string) {
  // resolve the path:
  // - when it's start with a slash, it's absolute
  // - otherwise, it's relative to the `relativeTo` path
  if (path.length === 0) {
    return relativeTo;
  }
  if (path.startsWith("/")) {
    // For absolute paths, resolve relative to root directory to resolve
    // something like "/foo/../bar" to "/bar"
    return resolvePath("/", path.slice(1));
  }

  // `relativeTo` must start with a slash. It must be at least "/".
  if (!relativeTo.startsWith("/")) {
    throw new Error(`"relativeTo" must start with a slash: "${relativeTo}"`);
  }

  // For further processing, we need the segments of `relativeTo`.
  // In case, the `relativeTo` is just "/", we need an empty array.
  // Otherwise, we split it by slashes and remove the first empty segment.
  // In case, `relativeTo` ends with a slash while is not just "/",
  // `relativeTo` will be sliced to remove the last slash.
  const relativeToSegments = relativeTo.length === 1
    ? []
    : relativeTo.endsWith("/")
      ? relativeTo.slice(1, -1).split("/")
      : relativeTo.slice(1).split("/");

  // If any of the segments in `relativeTo` is "." or "..", resolve them first.
  if (relativeToSegments.includes(".") || relativeToSegments.includes("..")) {
    return resolvePath(resolvePath("/", relativeTo), path);
  }

  // `path` is always relative.
  // `path` may contain segments like ".." or ".".
  // In case, `path` ends with a slash, this last slash is sliced off.
  const pathSegments = path.endsWith("/")
    ? path.slice(0, -1).split("/")
    : path.split("/");

  // Validate segments in `relativeTo` and `path` for leading or trailing whitespace
  // as well as empty segments. These are not allowed.
  if (relativeToSegments.includes("")) {
    throw new Error(`Invalid "relativeTo" directory - Containing empty segments: "${relativeTo}"`);
  }
  if (pathSegments.includes("")) {
    throw new Error(`Invalid "path" - Containing empty segments: "${path}"`);
  }
  if (relativeToSegments.some((segment) => segment !== segment.trim())) {
    throw new Error(`Invalid "relativeTo" directory - Some segments containing leading or trailing whitespaces: "${relativeTo}"`);
  }
  if (pathSegments.some((segment) => segment !== segment.trim())) {
    throw new Error(`Invalid "path" - Some segments containing leading or trailing whitespaces: "${path}"`);
  }

  // As long as there are segments in `path`, take the first segment and
  // resolve it against the `relativeTo` segments.
  while (pathSegments.length > 0) {
    const segment = pathSegments.shift();
    if (segment === "..") {
      if (relativeToSegments.length === 0) {
        throw new Error(`Cannot resolve path "${path}" relative to current working directory "${relativeTo}"`);
      }
      relativeToSegments.pop();
    } else if (segment !== ".") {
      relativeToSegments.push(segment!);
    }
  }

  return `/${relativeToSegments.join("/")}`;
}

/**
 * Check if targetPath is the same as or a child of parentPath
 */
export function isSamePathOrChild(targetPath: string, parentPath: string): boolean {
  const normalizedTarget = `${resolvePath("/", targetPath)}/`;
  const normalizedParent = `${resolvePath("/", parentPath)}/`;

  if (normalizedTarget === normalizedParent) {
    return true;
  }

  // Check if target is a child of parent
  return normalizedTarget.startsWith(normalizedParent);
}
