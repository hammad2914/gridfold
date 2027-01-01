import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { cx, useGrid, useIsomorphicLayoutEffect } from './context';

interface PopoverProps {
  /** The element the popover hangs from. */
  anchor: HTMLElement;
  /** Opens the popover at this place in the window. It then closes on a scroll, which would move it off its cell. */
  point?: { x: number; y: number };
  onClose: (reason?: 'escape') => void;
  label: string;
  role?: 'dialog' | 'menu' | 'listbox';
  id?: string;
  /** Whether focus moves into the popover when it opens. */
  focus?: boolean;
  /** Set when a control inside the grid or another popover opens this one. Its events then stay its own. */
  nested?: boolean;
  className?: string;
  children: ReactNode;
}

interface Placement {
  left: number;
  top: number;
  maxHeight: number;
}

const GAP = 4;
const MARGIN = 8;

/** The popovers that are open, each one opened from the one before it or from the grid. */
const openPopovers: { readonly current: HTMLElement | null }[] = [];

function stop(event: SyntheticEvent) {
  event.stopPropagation();
}

/** A portal hands its events to the component that drew it: here a cell or a header, which would act on them. */
const OWN_EVENTS = {
  onPointerDown: stop,
  onMouseDown: stop,
  onClick: stop,
  onDoubleClick: stop,
  onContextMenu: stop,
  onKeyDown: stop,
};

/** Copies the custom properties of an inline style, so a popover outside the grid keeps its theme. */
function customProperties(style: CSSProperties | undefined): CSSProperties | undefined {
  if (!style) return undefined;
  const out: Record<string, unknown> = {};
  let any = false;
  for (const key of Object.keys(style)) {
    if (key.startsWith('--')) {
      out[key] = (style as Record<string, unknown>)[key];
      any = true;
    }
  }
  return any ? (out as CSSProperties) : undefined;
}

/**
 * A floating panel anchored to an element. It is portalled to the body so that no scrolling or
 * clipping ancestor of the grid can cut it off, and closes on Escape or a press outside it.
 */
export function Popover({
  anchor,
  point,
  onClose,
  label,
  role = 'dialog',
  id,
  focus = true,
  nested = false,
  className,
  children,
}: PopoverProps) {
  const grid = useGrid();
  const ref = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);
  // The panel is drawn at the end of the body, outside whatever gave the grid its font, so it
  // takes the grid's font by name.
  const [fontFamily] = useState(() => {
    const root = grid.rootRef.current;
    return root && typeof getComputedStyle === 'function' ? getComputedStyle(root).fontFamily : undefined;
  });

  const place = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    if (!anchor.isConnected) {
      onClose();
      return;
    }
    const a = point
      ? { left: point.x, right: point.x, top: point.y, bottom: point.y }
      : anchor.getBoundingClientRect();
    const width = el.offsetWidth;
    const height = el.scrollHeight;
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = document.documentElement.clientHeight;

    // The edges where lines start are in line, and the panel stays inside the window.
    const wanted = grid.rtl ? a.right - width : a.left;
    const left = Math.max(MARGIN, Math.min(wanted, viewportWidth - width - MARGIN));
    const below = viewportHeight - a.bottom - GAP - MARGIN;
    const above = a.top - GAP - MARGIN;
    // Open downwards unless the panel only fits above.
    const next: Placement =
      height <= below || below >= above
        ? { left, top: a.bottom + GAP, maxHeight: Math.max(120, below) }
        : { left, top: a.top - GAP - Math.min(height, above), maxHeight: Math.max(120, above) };

    setPlacement((current) =>
      current && current.left === next.left && current.top === next.top && current.maxHeight === next.maxHeight
        ? current
        : next
    );
  }, [anchor, point, onClose, grid.rtl]);

  // Content can change size while open, so the position is checked after every render.
  useIsomorphicLayoutEffect(() => {
    place();
  });

  useEffect(() => {
    openPopovers.push(ref);
    return () => {
      openPopovers.splice(openPopovers.indexOf(ref), 1);
    };
  }, []);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      // A press in a list or calendar opened from this popover is a press inside it.
      if (openPopovers.slice(openPopovers.indexOf(ref) + 1).some((other) => other.current?.contains(target))) return;
      if (ref.current?.contains(target) || (!point && anchor.contains(target))) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      // Escape closes one popover at a time, the last one opened first.
      if (event.key !== 'Escape' || openPopovers[openPopovers.length - 1] !== ref) return;
      event.stopPropagation();
      event.stopImmediatePropagation();
      onClose('escape');
      // A header cell is not focusable itself; its label is.
      const target = anchor.matches("button, input, [tabindex]")
        ? anchor
        : (anchor.querySelector<HTMLElement>("button, input, [tabindex]") ?? anchor);
      target.focus({ preventScroll: true });
    };
    const onScroll = (event: Event) => {
      if (!point) place();
      else if (!ref.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [anchor, point, onClose, place]);

  // Focus moves in once the panel has a position: until then it is hidden, and a hidden
  // element cannot take focus.
  const placed = placement !== null;
  useEffect(() => {
    if (!placed || !focus) return;
    // A panel can name where focus belongs. Without that it goes to the first control.
    const first =
      ref.current?.querySelector<HTMLElement>('[data-autofocus]') ??
      ref.current?.querySelector<HTMLElement>(
        'input:not([type="checkbox"]), select, [role="menuitem"], [role="menuitemradio"], button'
      );
    (first ?? ref.current)?.focus({ preventScroll: true });
  }, [placed, focus]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={cx('gf-popover-root', `gf-density-${grid.density}`, grid.className)}
      dir={grid.rtl ? 'rtl' : 'ltr'}
      data-gf-theme={grid.theme}
      style={fontFamily ? { ...customProperties(grid.style), fontFamily } : customProperties(grid.style)}
      {...(nested ? OWN_EVENTS : null)}
    >
      <div
        ref={ref}
        id={id}
        className={cx('gf-popover', className)}
        role={role}
        aria-label={label}
        tabIndex={-1}
        style={{
          left: placement?.left ?? 0,
          top: placement?.top ?? 0,
          maxHeight: placement?.maxHeight,
          minWidth: role === 'listbox' ? anchor.offsetWidth : undefined,
          visibility: placement ? 'visible' : 'hidden',
        }}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}
