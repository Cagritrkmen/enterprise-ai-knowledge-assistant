/**
 * MOCK DATA for Milestone 1 only. Nothing here comes from the backend or from a model.
 * It exists to design the layout and UI states; it is replaced by real API data in Milestone 5.
 */
import type { Citation, KnowledgeDocument, MockExchange } from "./types";

export const mockDocuments: KnowledgeDocument[] = [
  { id: "doc-1", name: "employee-handbook.pdf", kind: "pdf", status: "indexed", pages: 12 },
  { id: "doc-2", name: "remote-work-guidelines.pdf", kind: "pdf", status: "indexed", pages: 5 },
  { id: "doc-3", name: "security-policy.md", kind: "md", status: "indexed", pages: 1 },
  { id: "doc-4", name: "expense-policy.txt", kind: "txt", status: "processing", pages: null },
  {
    id: "doc-5",
    name: "scanned-contract.pdf",
    kind: "pdf",
    status: "failed",
    pages: null,
    detail: "Scanned PDF: no extractable text",
  },
];

export const mockCitations: Citation[] = [
  {
    id: "c1",
    documentName: "employee-handbook.pdf",
    page: 7,
    score: 0.82,
    excerpt:
      "Full-time employees accrue 14 days of paid annual leave during their first five years of service. Leave requests must be submitted at least ten working days in advance.",
  },
  {
    id: "c2",
    documentName: "employee-handbook.pdf",
    page: 8,
    score: 0.74,
    excerpt:
      "Up to five unused leave days may be carried over into the next calendar year. Days beyond this limit expire on 31 March.",
  },
  {
    id: "c3",
    documentName: "remote-work-guidelines.pdf",
    page: 3,
    score: 0.79,
    excerpt:
      "Employees working remotely must connect through the company VPN before accessing internal systems. Public Wi-Fi may only be used together with the VPN.",
  },
  {
    id: "c4",
    documentName: "security-policy.md",
    page: 1,
    score: 0.71,
    excerpt:
      "Multi-factor authentication is mandatory for all accounts. Passwords must contain at least 12 characters and must not be reused across services.",
  },
];

export const mockExchanges: MockExchange[] = [
  {
    id: "leave",
    question:
      "How many days of annual leave do new employees get, and can unused days be carried over?",
    segments: [
      {
        text: "New full-time employees receive 14 days of paid annual leave, and requests need to be submitted at least ten working days ahead.",
        citationId: "c1",
      },
      {
        text: " Up to five unused days can be carried over into the next year; anything beyond that expires on 31 March.",
        citationId: "c2",
      },
    ],
    citationIds: ["c1", "c2"],
    abstained: false,
  },
  {
    id: "remote",
    question: "What security rules apply when I work remotely?",
    segments: [
      {
        text: "You must connect through the company VPN before accessing internal systems, and public Wi-Fi is only allowed together with the VPN.",
        citationId: "c3",
      },
      {
        text: " Multi-factor authentication is mandatory, and passwords need at least 12 characters without reuse across services.",
        citationId: "c4",
      },
    ],
    citationIds: ["c3", "c4"],
    abstained: false,
  },
  {
    id: "stock",
    question: "What is the vesting schedule for employee stock options?",
    segments: [
      {
        text: "I could not find anything about stock option vesting in the indexed documents, so I can't answer this reliably. Try uploading the relevant policy, or rephrase the question.",
      },
    ],
    citationIds: [],
    abstained: true,
  },
];
