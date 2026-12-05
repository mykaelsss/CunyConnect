/** Links to pages whose address holds an id with characters a URL path must escape, such as a chat's "type:id". */
export function chatHref(cid: string) {
  return `/chat/${encodeURIComponent(cid)}`;
}

export function chatDetailsHref(cid: string) {
  return `/chat-details/${encodeURIComponent(cid)}`;
}

export function chatMembersHref(cid: string) {
  return `/chat-members/${encodeURIComponent(cid)}`;
}
