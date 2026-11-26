"use client";

import {
  useEffect,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { useCurrentUser } from "@/lib/users/useCurrentUser";
import { useUserLanguage } from "@/lib/users/language";
import { getModuleAccess } from "@/lib/users/access";
import { ArchiveExplorerProvider, useArchiveExplorer } from "./ArchiveExplorerContext";
import { ArchiveToolbar } from "./ArchiveToolbar";
import { ArchiveTreePane } from "./ArchiveTreePane";
import { TreeDndProvider } from "./ArchiveTreeDnd";
import { canGoBack, canGoForward, initialArchiveHistory, visitArchivePath } from "./history";
import { fallbackLocation } from "./location";

const PANE_MIN = 180;
const PANE_MAX = 480;
const PANE_DEFAULT = 260;
const PANE_WIDTH_KEY = "archive.explorer.paneWidth";
const PANE_OPEN_KEY = "archive.explorer.paneOpen";

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage unavailable (private mode etc.) — preference just isn't kept.
  }
}

// Re-read saved preferences when another tab changes them.
function subscribeStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function clampWidth(width: number) {
  return Math.round(Math.min(PANE_MAX, Math.max(PANE_MIN, width)));
}

// Windows Explorer-style frame around every archive page: a resizable,
// collapsible navigation pane (folder tree) to the right of the dashboard
// sidebar, and a sticky command bar (Back/Forward/Up, address bar) above
// the page content. On small screens the pane becomes a slide-in drawer.
// `sidebarWidth` is the dashboard sidebar's current desktop width, so the
// fixed pane can sit right next to it.
export function ArchiveExplorerShell({ sidebarWidth, children }: { sidebarWidth: number; children: ReactNode }) {
  return (
    <ArchiveExplorerProvider>
      <ShellFrame sidebarWidth={sidebarWidth}>{children}</ShellFrame>
    </ArchiveExplorerProvider>
  );
}

function ShellFrame({ sidebarWidth, children }: { sidebarWidth: number; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const explorer = useArchiveExplorer();
  const currentUser = useCurrentUser();
  const { locale } = useUserLanguage(currentUser);
  const archiveAccess = currentUser ? getModuleAccess(currentUser, "ARCHIVE") : null;
  const hasAccess = !currentUser || archiveAccess!.enabled;
  const isArchiveAdmin = archiveAccess?.level === "ADMIN";

  // Pane preferences: the saved value (null during the server render, so
  // hydration matches) until the user changes it in this session.
  const storedOpen = useSyncExternalStore(
    subscribeStorage,
    () => readStorage(PANE_OPEN_KEY),
    () => null,
  );
  const storedWidth = useSyncExternalStore(
    subscribeStorage,
    () => readStorage(PANE_WIDTH_KEY),
    () => null,
  );
  const [paneOpenOverride, setPaneOpenOverride] = useState<boolean | null>(null);
  const [paneWidthOverride, setPaneWidthOverride] = useState<number | null>(null);
  const paneOpen = paneOpenOverride ?? storedOpen !== "0";
  const paneWidth = paneWidthOverride ?? (Number(storedWidth) ? clampWidth(Number(storedWidth)) : PANE_DEFAULT);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [resizing, setResizing] = useState(false);

  // --- Back/Forward bookkeeping (see history.ts) ---
  const [history, dispatchVisit] = useReducer(
    (state: typeof initialArchiveHistory, action: { path: string; viaPop: boolean }) => visitArchivePath(state, action.path, action.viaPop),
    initialArchiveHistory,
  );
  const popRef = useRef(false);

  useEffect(() => {
    const onPop = () => {
      popRef.current = true;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    dispatchVisit({ path: pathname, viaPop: popRef.current });
    popRef.current = false;
  }, [pathname]);

  // Navigating closes the mobile drawer.
  const [drawerPathname, setDrawerPathname] = useState(pathname);
  if (drawerPathname !== pathname) {
    setDrawerPathname(pathname);
    setDrawerOpen(false);
  }

  // --- Current location: what the page published, else derived from URL ---
  const published = explorer?.published;
  const nameForCode = explorer?.nameForCode ?? (() => null);
  const location = published && published.pathname === pathname ? published.location : fallbackLocation(pathname, locale, nameForCode);

  // Alt+↑ = Up one level, as in Explorer. (Alt+←/→ are the browser's own
  // back/forward and already reach the history tracking above via popstate.)
  const upHref = location.upHref;
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.altKey && event.key === "ArrowUp" && upHref) {
        event.preventDefault();
        router.push(upHref);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router, upHref]);

  function togglePane() {
    // Below lg the button opens the drawer instead of the docked pane.
    if (window.matchMedia("(min-width: 1024px)").matches) {
      writeStorage(PANE_OPEN_KEY, paneOpen ? "0" : "1");
      setPaneOpenOverride(!paneOpen);
    } else {
      setDrawerOpen((open) => !open);
    }
  }

  function startResize(event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    setResizing(true);

    let latestWidth = paneWidth;
    const onMove = (moveEvent: PointerEvent) => {
      latestWidth = clampWidth(moveEvent.clientX - sidebarWidth);
      setPaneWidthOverride(latestWidth);
    };
    const onUp = (upEvent: PointerEvent) => {
      handle.releasePointerCapture(upEvent.pointerId);
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      setResizing(false);
      writeStorage(PANE_WIDTH_KEY, String(latestWidth));
    };
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
  }

  function resizeWithKeyboard(delta: number) {
    const next = clampWidth(paneWidth + delta);
    writeStorage(PANE_WIDTH_KEY, String(next));
    setPaneWidthOverride(next);
  }

  // No archive access: the pages themselves render the "no access" message;
  // the chrome would only show empty/failed trees.
  if (!hasAccess) return <div className="px-6 pt-[70px] lg:px-10 lg:pt-10">{children}</div>;

  const dockedWidth = paneOpen ? paneWidth : 0;
  const tree = <ArchiveTreePane locale={locale} location={location} isArchiveAdmin={isArchiveAdmin} />;

  return (
    // Drag & drop (tree rows and main-list rows, dropped on tree or list
    // folders) shares one provider, so there is one drop pipeline and one toast.
    <TreeDndProvider locale={locale} enabled={isArchiveAdmin}>
      <div style={{ ["--archive-pane-width" as string]: `${dockedWidth}px` }} className={resizing ? "cursor-col-resize select-none" : ""}>
        {/* Desktop navigation pane, docked next to the dashboard sidebar. */}
        {paneOpen && (
          <aside
            className="fixed top-0 z-20 hidden h-screen border-r border-lineSecondary bg-white lg:block"
            style={{ left: sidebarWidth, width: paneWidth }}
            aria-label={locale === "nb" ? "Navigasjonsrute" : "Navigation pane"}
          >
            {tree}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-valuemin={PANE_MIN}
              aria-valuemax={PANE_MAX}
              aria-valuenow={paneWidth}
              aria-label={locale === "nb" ? "Endre bredde på navigasjonsruten" : "Resize navigation pane"}
              tabIndex={0}
              onPointerDown={startResize}
              onDoubleClick={() => resizeWithKeyboard(PANE_DEFAULT - paneWidth)}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft") resizeWithKeyboard(-16);
                if (event.key === "ArrowRight") resizeWithKeyboard(16);
              }}
              className={`absolute -right-[3px] top-0 h-full w-[6px] cursor-col-resize outline-none transition-colors hover:bg-logoblue/30 focus-visible:bg-logoblue/40 ${resizing ? "bg-logoblue/40" : ""}`}
            />
          </aside>
        )}

        {/* Mobile drawer. */}
        {drawerOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label={locale === "nb" ? "Navigasjonsrute" : "Navigation pane"}
          >
            <button
              type="button"
              aria-label={locale === "nb" ? "Lukk" : "Close"}
              className="absolute inset-0 bg-black/30"
              onClick={() => setDrawerOpen(false)}
            />
            <div className="absolute inset-y-0 left-0 flex w-[85vw] max-w-[320px] flex-col bg-white shadow-xl">{tree}</div>
          </div>
        )}

        <div className="archive-explorer-content pt-[60px] lg:pt-0">
          <div className="sticky top-[60px] z-10 border-b border-lineSecondary bg-white/95 backdrop-blur lg:top-0">
            <ArchiveToolbar
              locale={locale}
              location={location}
              canGoBack={canGoBack(history)}
              canGoForward={canGoForward(history)}
              onBack={() => router.back()}
              onForward={() => router.forward()}
              onTogglePane={togglePane}
              paneOpen={paneOpen}
            />
          </div>
          <div key={explorer?.refreshVersion ?? 0} className="mx-auto w-full max-w-4xl px-6 pt-6 lg:max-w-[1600px] lg:px-10 lg:pt-8">
            {children}
          </div>
        </div>

        <style jsx>{`
          @media (min-width: 1024px) {
            .archive-explorer-content {
              padding-left: var(--archive-pane-width);
            }
          }
        `}</style>
      </div>
    </TreeDndProvider>
  );
}
