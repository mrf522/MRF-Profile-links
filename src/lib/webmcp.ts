export interface WebMcpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (args?: Record<string, unknown>) => Promise<unknown> | unknown;
}

interface NavigatorModelContext {
  registerTool?: (tool: WebMcpToolDefinition) => void;
  provideContext?: (context: { tools: WebMcpToolDefinition[] }) => void;
}

declare global {
  interface Window {
    __mrfqrWebMcpRegistered?: boolean;
    __mrfqrNavigate?: (path: string) => void;
  }
}

function buildToolDefinitions(): WebMcpToolDefinition[] {
  return [
    {
      name: 'get_pricing_catalog',
      description:
        'Retrieve active MRF-QR subscription plans, credit top-up packages, and official support contact channels.',
      inputSchema: {
        type: 'object',
        properties: {},
      },
      execute: async () => {
        const res = await fetch('/api/catalog', { headers: { Accept: 'application/json' } });
        if (!res.ok) {
          throw new Error(`Catalog request failed with HTTP ${res.status}`);
        }
        return res.json();
      },
    },
    {
      name: 'lookup_bio_profile',
      description:
        'Fetch a published MRF-QR Link-in-Bio profile, social links, and vCard contact details by @handle.',
      inputSchema: {
        type: 'object',
        properties: {
          handle: {
            type: 'string',
            description: 'Public MRF-QR bio handle without @ (for example: mrfcorb).',
          },
        },
        required: ['handle'],
      },
      execute: async (args = {}) => {
        const rawHandle = typeof args.handle === 'string' ? args.handle : 'mrfcorb';
        const cleanHandle = rawHandle.trim().replace(/^@+/, '').toLowerCase() || 'mrfcorb';
        const res = await fetch(`/api/public/bio/${encodeURIComponent(cleanHandle)}`, {
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) {
          return { found: false, handle: cleanHandle, status: res.status };
        }
        return res.json();
      },
    },
    {
      name: 'navigate_mrfqr_page',
      description:
        'Navigate the browser view to a public MRF-QR page such as home, about, contact, terms, privacy, or a @handle bio page.',
      inputSchema: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'Target path: /, /about, /contact, /terms, /privacy, or /@mrfcorb.',
          },
        },
        required: ['path'],
      },
      execute: (args = {}) => {
        const rawPath = typeof args.path === 'string' ? args.path.trim() : '/';
        const normalized = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
        if (typeof window.__mrfqrNavigate === 'function') {
          window.__mrfqrNavigate(normalized);
        } else {
          window.history.pushState({}, '', normalized);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }
        return { navigatedTo: normalized };
      },
    },
    {
      name: 'get_platform_faq',
      description:
        'Return answers to common questions about MRF-QR dynamic PDF QR codes, free scanning, and serial activation.',
      inputSchema: {
        type: 'object',
        properties: {},
      },
      execute: () => ({
        brand: 'MRF-QR',
        contactEmail: 'mrf.corb@gmail.com',
        contactPhone: '+9647729298910',
        faqs: [
          {
            question: 'Do visitors need an app to scan my QR code?',
            answer:
              'No. Every MRF-QR code opens directly in any smartphone camera browser with no app download required.',
          },
          {
            question: 'What happens to my printed QR when I replace a PDF?',
            answer:
              'Your printed QR code never changes. Upload a new PDF version inside your dashboard and every existing printed code serves the new file.',
          },
          {
            question: 'Are scans and link clicks really free forever?',
            answer:
              'Yes. Bio page visits, QR scans, and link clicks are always free and unlimited. Credits apply only when uploading or replacing PDF files (1 credit = 1 MB).',
          },
        ],
      }),
    },
  ];
}

export function registerMrfQrWebMcpTools(): void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  if (window.__mrfqrWebMcpRegistered) return;

  const navWithModelContext = navigator as Navigator & {
    modelContext?: NavigatorModelContext;
  };
  const mc = navWithModelContext.modelContext;
  if (!mc) return;

  const tools = buildToolDefinitions();
  try {
    if (typeof mc.registerTool === 'function') {
      for (const tool of tools) {
        try {
          mc.registerTool(tool);
        } catch {
          // Ignore duplicate tool registration if hot-reloaded
        }
      }
      window.__mrfqrWebMcpRegistered = true;
      return;
    }
    if (typeof mc.provideContext === 'function') {
      mc.provideContext({ tools });
      window.__mrfqrWebMcpRegistered = true;
    }
  } catch {
    // WebMCP registration failure must never disrupt page rendering
  }
}
