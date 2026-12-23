// 类目顺序（宝剑 2026-12-23 定）：翻开第一页是个人作品，工具与内容最后
export const BOOK_CATEGORIES=['个人产品','开源贡献','工具与内容','黑客松作品'];

// Keep the article as the content source; only reorder its book projection.
export function orderChapters(chapters) {
  return BOOK_CATEGORIES.flatMap(category=>chapters.filter(ch=>(BOOK_CATEGORIES.includes(ch.category)?ch.category:'工具与内容')===category)
    .map(ch=>({...ch,category}))).map((ch,index)=>({...ch,index}));
}

export function matchesChapter(chapter,query) {
  return `${chapter.title} ${chapter.category} ${chapter.label||''}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
}
