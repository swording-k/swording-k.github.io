import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {orderChapters,matchesChapter} from '../js/portfolio-catalog.mjs';
import {chapterPage} from '../js/portfolio-book-state.mjs';

test('grouping preserves every article once and assigns contiguous physical page indices',()=>{
  const source=[{title:'Atoll',category:'开源贡献'},{title:'FitGenius',category:'个人产品'},
    {title:'LoveCourt',category:'黑客松作品'},{title:'WorkIsland',category:'个人产品'},{title:'Notes'}];
  const chapters=orderChapters(source);
  assert.deepEqual(chapters.map(ch=>ch.title),['FitGenius','WorkIsland','Atoll','LoveCourt','Notes']);
  assert.equal(chapters.length,source.length);
  assert.deepEqual(chapters.map(ch=>chapterPage(ch.index,chapters.length)),[1,3,5,7,9]);
  assert.equal(chapters.at(-1).category,'工具与内容');
  assert.equal(source[0].index,undefined,'do not mutate original article metadata');
});
test('catalog search matches product names or category names',()=>{
  assert.equal(matchesChapter({title:'LoveCourt',category:'黑客松作品'},'  lovecourt '),true);
  assert.equal(matchesChapter({title:'Atoll',category:'开源贡献'},'开源'),true);
  assert.equal(matchesChapter({title:'FitGenius',category:'个人产品'},'开源'),false);
});
test('catalog search also matches the product alias kept in the label',()=>{
  assert.equal(matchesChapter({title:'MEME lab',category:'个人产品',label:'怪相馆 · 动态表情包'},'怪相馆'),true);
  assert.equal(matchesChapter({title:'MEME lab',category:'个人产品',label:'怪相馆 · 动态表情包'},'memelab'),false);
});
test('YoungMakers ranks second right after FitGenius and ahead of Atoll across site and book',async()=>{
  const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
  const cards=[...html.matchAll(/<(?:div class="featured-project|article class="project-card)[^>]*data-book-category="([^"]+)"[\s\S]*?<h3>([^<]+)<\/h3>/g)]
    .map(([,category,title])=>({title:title.trim(),category:category.trim()}));
  assert.equal(cards[0]?.title,'FitGenius');
  assert.equal(cards[1]?.title,'少年创想家');
  assert.equal(cards[2]?.title,'Atoll');
  const ordered=orderChapters(cards);
  assert.equal(ordered[0]?.title,'FitGenius');
  assert.equal(ordered[1]?.title,'少年创想家');
  assert.ok(ordered.findIndex(c=>c.title==='少年创想家') < ordered.findIndex(c=>c.title==='Atoll'));
});
