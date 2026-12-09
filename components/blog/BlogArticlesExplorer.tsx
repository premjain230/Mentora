"use client";

import React, { useState } from "react";
import Link from "next/link";

export interface BlogArticleSummary {
  slug: string;
  title: string;
  category: string;
  readTime: string;
  desc: string;
  date: string;
}

export function BlogArticlesExplorer({
  articles,
  categories,
}: {
  articles: BlogArticleSummary[];
  categories: string[];
}) {
  const [selectedCategory, setSelectedCategory] = useState("All Articles");

  const visible =
    selectedCategory === "All Articles"
      ? articles
      : articles.filter((a) => a.category === selectedCategory);

  return (
    <>
      <section className="blog-cats-section">
        <div className="wrap">
          <div className="blog-cats-bar" role="tablist" aria-label="Filter articles by category">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={selectedCategory === cat}
                className={`blog-cat-btn ${selectedCategory === cat ? "active" : ""}`}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="ui-section">
        <div className="wrap">
          {visible.length === 0 ? (
            <div className="ui-panel" style={{ padding: "32px 24px", textAlign: "center" }}>
              <p style={{ margin: "0 0 12px", color: "var(--text-secondary)" }}>
                No guides published in &ldquo;{selectedCategory}&rdquo; yet.
              </p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setSelectedCategory("All Articles")}
              >
                Show All Articles
              </button>
            </div>
          ) : (
            <div className="blog-articles-grid">
              {visible.map((art) => (
                <article key={art.slug} className="blog-card">
                  <div className="blog-card-meta">
                    <span className="blog-card-cat">{art.category}</span>
                    <span className="blog-card-dot" aria-hidden="true">·</span>
                    <span className="blog-card-time">{art.readTime}</span>
                  </div>
                  <h2 className="blog-card-title">
                    <Link href={`/blog/${art.slug}`}>{art.title}</Link>
                  </h2>
                  <p className="blog-card-desc">{art.desc}</p>
                  <div className="blog-card-footer">
                    <span className="blog-card-date">{art.date}</span>
                    <Link href={`/blog/${art.slug}`} className="blog-card-link">
                      Read Guide &rarr;
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
