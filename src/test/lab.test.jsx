import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import {
  LAB_ARTICLES, LAB_CATEGORIES, getArticleBySlug, getPublishedArticles, getComingArticles,
} from '../content/lab';
import Lab from '../pages/Lab';
import LabArticle from '../pages/LabArticle';

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/lab" element={<Lab />} />
        <Route path="/lab/:slug" element={<LabArticle />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('VSD Lab content', () => {
  it('has unique, URL-safe slugs', () => {
    const slugs = LAB_ARTICLES.map(a => a.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    slugs.forEach(s => expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/));
  });

  it('uses only known categories and statuses', () => {
    LAB_ARTICLES.forEach(a => {
      expect(LAB_CATEGORIES[a.category]).toBeDefined();
      expect(['published', 'coming']).toContain(a.status);
    });
  });

  it('published articles have a date and a body', () => {
    getPublishedArticles().forEach(a => {
      expect(a.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(a.body.trim().length).toBeGreaterThan(0);
    });
  });

  it('does not expose "coming" articles by slug', () => {
    getComingArticles().forEach(a => expect(getArticleBySlug(a.slug)).toBeNull());
  });
});

describe('VSD Lab pages', () => {
  it('index lists published and coming articles', () => {
    renderAt('/lab');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('AI applicata al sim racing');
    getPublishedArticles().forEach(a => expect(screen.getByText(a.title)).toBeInTheDocument());
    getComingArticles().forEach(a => expect(screen.getByText(a.title)).toBeInTheDocument());
  });

  it('renders a published article', () => {
    const [first] = getPublishedArticles();
    renderAt(`/lab/${first.slug}`);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(first.title);
  });

  it('shows not found for unknown or unpublished slugs', () => {
    renderAt('/lab/non-esiste');
    expect(screen.getByText('Guida non trovata')).toBeInTheDocument();
  });
});
