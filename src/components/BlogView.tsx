import React, { useState } from 'react';
import { ArrowLeft, BookOpen, Calendar, Clock, PenSquare } from 'lucide-react';
import { BlogPost } from '../types/marketplace';

interface BlogViewProps {
  posts: BlogPost[];
  isAdmin: boolean;
  onOpenBlogAdmin: () => void;
}

export const BlogView: React.FC<BlogViewProps> = ({ posts, isAdmin, onOpenBlogAdmin }) => {
  const [selectedPost, setSelectedPost] = useState<BlogPost | null>(null);
  const [categoryFilter, setCategoryFilter] = useState('All');

  const categories = ['All', ...Array.from(new Set(posts.map((p) => p.category)))];
  const visiblePosts =
    categoryFilter === 'All' ? posts : posts.filter((p) => p.category === categoryFilter);

  if (selectedPost) {
    return (
      <article className="mx-auto max-w-[820px] space-y-6 py-4">
        <button
          type="button"
          onClick={() => setSelectedPost(null)}
          className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer hover:underline"
          style={{ color: 'var(--accent)' }}
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Automotive Journal</span>
        </button>

        <div
          className="overflow-hidden border"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          <div className="aspect-[16/9] w-full overflow-hidden" style={{ backgroundColor: 'var(--bg-surface-alt)' }}>
            <img
              src={selectedPost.coverImage}
              alt={selectedPost.title}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>

          <div className="space-y-6 p-6 sm:p-10">
            <div
              className="flex flex-wrap items-center gap-3 text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              <span className="font-semibold" style={{ color: 'var(--accent)' }}>
                {selectedPost.category}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Calendar className="h-3.5 w-3.5" />
                {selectedPost.createdAt}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="h-3.5 w-3.5" />
                {selectedPost.readTimeMinutes} min read
              </span>
              <span aria-hidden="true">·</span>
              <span>By {selectedPost.author}</span>
            </div>

            <h1
              className="font-display text-2xl sm:text-4xl leading-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              {selectedPost.title}
            </h1>

            <p className="text-base leading-relaxed font-medium" style={{ color: 'var(--text-muted)' }}>
              {selectedPost.excerpt}
            </p>

            <div
              className="border-t pt-6 space-y-4 text-sm sm:text-base leading-relaxed"
              style={{ borderColor: 'var(--border-color)', color: 'var(--text-primary)' }}
            >
              {selectedPost.content.split(/\n\n+/).map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <div className="space-y-8 py-4">
      <div
        className="flex flex-wrap items-end justify-between gap-4 border-b pb-6"
        style={{ borderColor: 'var(--border-color)' }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--accent)' }}>
            <BookOpen className="h-3.5 w-3.5" />
            <span>Editorial & Buyer Guides</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl" style={{ color: 'var(--text-primary)' }}>
            Car Blog & Inspection Journal
          </h1>
          <p className="text-sm max-w-2xl" style={{ color: 'var(--text-muted)' }}>
            Collector market dispatches, cross-border import checklists, and vehicle inspection guides.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenBlogAdmin}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              <PenSquare className="h-3.5 w-3.5" />
              <span>Write / Manage Articles</span>
            </button>
          )}
        </div>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-2">
        {categories.map((cat) => {
          const active = categoryFilter === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className="border px-3.5 py-1.5 text-xs font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                color: active ? 'var(--accent-fg)' : 'var(--text-primary)',
                borderColor: active ? 'var(--accent)' : 'var(--border-color)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {visiblePosts.length === 0 ? (
        <div
          className="border p-10 text-center text-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)',
            color: 'var(--text-muted)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          No articles published yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {visiblePosts.map((post) => (
            <article
              key={post.id}
              className="group flex flex-col overflow-hidden border transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <button
                type="button"
                onClick={() => setSelectedPost(post)}
                className="aspect-[16/10] w-full overflow-hidden cursor-pointer"
                style={{ backgroundColor: 'var(--bg-surface-alt)' }}
              >
                <img
                  src={post.coverImage}
                  alt={post.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
              </button>

              <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                    <span className="font-semibold" style={{ color: 'var(--accent)' }}>
                      {post.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{post.readTimeMinutes} min read</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedPost(post)}
                    className="block text-left cursor-pointer"
                  >
                    <h2
                      className="font-display text-lg leading-snug group-hover:underline"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {post.title}
                    </h2>
                  </button>

                  <p className="text-xs leading-relaxed line-clamp-3" style={{ color: 'var(--text-muted)' }}>
                    {post.excerpt}
                  </p>
                </div>

                <div
                  className="flex items-center justify-between border-t pt-3 text-xs"
                  style={{ borderColor: 'var(--border-color)', color: 'var(--text-muted)' }}
                >
                  <span>
                    {post.author} · {post.createdAt}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedPost(post)}
                    className="font-medium hover:underline cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    Read Article
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
