export type NamespaceRole = "owner" | "editor" | "viewer";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface NamespaceItem {
  id: string;
  name: string;
  slug: string;
  ownerId?: string;
  role: NamespaceRole;
  createdAt?: string;
}

export interface NamespaceMemberItem {
  id: string;
  userId: string;
  email: string;
  name: string;
  role: NamespaceRole;
  createdAt: string;
}

export interface LinkItem {
  id: string;
  namespaceId: string;
  namespaceName: string;
  namespaceSlug: string;
  alias: string;
  title: string;
  destinationUrl: string;
  description: string;
  tags: string[];
  createdById?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SearchResultItem extends LinkItem {
  score: number;
  matchReasons: string[];
}

export interface DuplicateSuggestion {
  id: string;
  namespaceId: string;
  namespaceName: string;
  namespaceSlug: string;
  alias: string;
  title: string;
  destinationUrl: string;
  tags: string[];
  score: number;
  matchReasons: string[];
}

export interface CollectionLinkItem {
  collectionId: string;
  linkId: string;
  alias: string;
  title: string;
  destinationUrl: string;
  description: string;
  tags: string[];
  namespaceId: string;
  namespaceName: string;
  namespaceSlug: string;
}

export interface CollectionItem {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  links: CollectionLinkItem[];
}

export interface ShareItem {
  id: string;
  token: string;
  linkId: string | null;
  collectionId: string | null;
  createdAt: string;
}
