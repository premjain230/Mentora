import type { SkillPath } from "../types";

const SHARED_SEED_SQL = `-- Pre-seeded Relational Analytics Database (SQLite)
-- Tables: customers(id, name, tier, country)
--         products(id, name, category, price)
--         orders(id, customer_id, product_id, quantity, total, order_date, status)`;

export const SQL_FOUNDATIONS_PATH: SkillPath = {
  id: "sql-foundations",
  slug: "sql-foundations",
  categoryId: "data-science",
  title: "SQL & Relational Data Querying",
  subtitle:
    "Write real SQL queries directly in your browser against a live relational database — from SELECT and WHERE to GROUP BY and JOINs.",
  description:
    "SQL is the universal language of data analysis and backend engineering. Query real relational tables (`customers`, `products`, `orders`) using an in-browser SQLite engine and inspect instant result tables.",
  level: "Beginner to Intermediate",
  estimatedHours: 5,
  runtimeType: "sql",
  isLive: true,
  objectives: [
    "Filter and sort relational rows cleanly with SELECT, WHERE, and ORDER BY.",
    "Summarize business metrics using COUNT, SUM, AVG, GROUP BY, and HAVING.",
    "Combine normalized tables accurately with INNER JOIN.",
    "Build multi-table analytical queries for revenue and retention reporting.",
  ],
  prerequisites: ["No prior database or SQL setup needed—runs live in your browser."],
  modules: [
    {
      id: "sql-mod-1",
      title: "Module 1: Filtering & Sorting Rows",
      level: "beginner",
      description: "Query specific columns, filter conditions, and rank results.",
      lessonSlugs: ["select-and-where-filtering", "sorting-and-top-results"],
    },
    {
      id: "sql-mod-2",
      title: "Module 2: Aggregations, Joins & Capstone",
      level: "intermediate",
      description: "Group metrics across categories, join tables, and ship a revenue report.",
      lessonSlugs: ["groupby-and-aggregates", "inner-joins-across-tables", "capstone-revenue-by-tier"],
    },
  ],
  lessons: [
    {
      id: "sql-select-where",
      slug: "select-and-where-filtering",
      moduleId: "sql-mod-1",
      moduleTitle: "Module 1: Filtering & Sorting Rows",
      level: "beginner",
      title: "Filtering Records with SELECT & WHERE",
      summary: "Retrieve specific columns and filter rows by status and numeric thresholds.",
      estimatedMinutes: 8,
      runtimeType: "sql",
      objectives: [
        "Select explicit columns instead of `SELECT *` for clarity.",
        "Combine conditions with `WHERE` and `AND`.",
      ],
      conceptCheck: {
        question: "In SQL execution order, when does the `WHERE` clause filter rows?",
        options: [
          "Before `SELECT` picks columns or aggregates values",
          "After `ORDER BY` sorts the final output",
          "Only on `TEXT` columns",
          "After `LIMIT` trims rows",
        ],
        correctIndex: 0,
        explanation:
          "`WHERE` filters raw table rows early, before projection (`SELECT`), grouping, or sorting—making queries both clearer and faster.",
      },
      explanationBlocks: [
        {
          heading: "Reading relational tables cleanly",
          paragraphs: [
            "Every SQL `SELECT` query specifies which columns you want (`SELECT id, total`) and which table they live in (`FROM orders`). Adding `WHERE` restricts rows to those matching your condition.",
          ],
          codeExample: {
            language: "sql",
            title: "Filter paid orders above $50",
            code: `SELECT id, customer_id, total, order_date
FROM orders
WHERE status = 'paid' AND total >= 50;`,
          },
        },
      ],
      commonMistakes: [
        "Using double quotes `\"paid\"` instead of single quotes `'paid'` for string literals in SQL.",
      ],
      challengePrompt:
        "Query `orders` to return `id`, `total`, and `order_date` for all rows where `status = 'paid'` AND `total >= 50`.",
      hints: [
        "Write `SELECT id, total, order_date FROM orders WHERE status = 'paid' AND total >= 50;`.",
      ],
      starterFiles: [
        {
          path: "query.sql",
          language: "sql",
          content: `${SHARED_SEED_SQL}

-- TODO: Return id, total, order_date for paid orders with total >= 50
SELECT id, total, order_date
FROM orders;
`,
        },
      ],
      checks: [
        {
          id: "chk-sql-sel-1",
          label: "Returns exactly the 4 paid orders with total >= 50",
          type: "sql_assert",
          pythonTest: `assert _last_columns == ["id", "total", "order_date"] and len(_last_rows) == 4 and all(r[1] >= 50 for r in _last_rows)`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-08",
    },
    {
      id: "sql-order-limit",
      slug: "sorting-and-top-results",
      moduleId: "sql-mod-1",
      moduleTitle: "Module 1: Filtering & Sorting Rows",
      level: "beginner",
      title: "Sorting & Top-N Queries (ORDER BY & LIMIT)",
      summary: "Rank products or orders from highest to lowest and return the top N entries.",
      estimatedMinutes: 8,
      runtimeType: "sql",
      objectives: [
        "Sort descending using `ORDER BY column DESC`.",
        "Cap result rows with `LIMIT`.",
      ],
      explanationBlocks: [
        {
          heading: "Finding top performers",
          paragraphs: [
            "Tables have no guaranteed display order unless you specify `ORDER BY`. Use `DESC` for highest-first and `LIMIT N` to return only the top N rows.",
          ],
        },
      ],
      commonMistakes: ["Using `ORDER BY` without `DESC`, which defaults to ascending (lowest first)."],
      challengePrompt:
        "Query `products` to return `name`, `category`, and `price` for the top 2 most expensive products (`ORDER BY price DESC LIMIT 2`).",
      hints: ["Add `ORDER BY price DESC LIMIT 2;` to your query."],
      starterFiles: [
        {
          path: "query.sql",
          language: "sql",
          content: `${SHARED_SEED_SQL}

-- TODO: Return name, category, price of top 2 most expensive products
SELECT name, category, price
FROM products;
`,
        },
      ],
      checks: [
        {
          id: "chk-sql-ord-1",
          label: "Returns top 2 products ordered highest price first (59.0, 49.0)",
          type: "sql_assert",
          pythonTest: `assert _last_columns == ["name", "category", "price"] and len(_last_rows) == 2 and _last_rows[0][2] == 59.0 and _last_rows[1][2] == 49.0`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-08",
    },
    {
      id: "sql-groupby-aggregates",
      slug: "groupby-and-aggregates",
      moduleId: "sql-mod-2",
      moduleTitle: "Module 2: Aggregations, Joins & Capstone",
      level: "intermediate",
      title: "GROUP BY & Aggregate Metrics",
      summary: "Compute order counts and total revenue grouped by order status or category.",
      estimatedMinutes: 12,
      runtimeType: "sql",
      objectives: [
        "Aggregate rows using `COUNT(*)` and `SUM(total)`.",
        "Group rows by a dimension with `GROUP BY` and alias metrics with `AS`.",
      ],
      conceptCheck: {
        question: "Which keyword filters *after* `GROUP BY` has computed aggregate totals?",
        options: ["WHERE", "HAVING", "ORDER BY", "DISTINCT"],
        correctIndex: 1,
        explanation:
          "`WHERE` filters individual rows before grouping, while `HAVING` filters grouped buckets (such as `HAVING SUM(total) > 100`).",
      },
      explanationBlocks: [
        {
          heading: "Collapsing rows into summary buckets",
          paragraphs: [
            "Every non-aggregated column in your `SELECT` list must appear in `GROUP BY`. Always use clear column aliases like `AS order_count` and `AS revenue`.",
          ],
        },
      ],
      commonMistakes: ["Selecting a raw column that isn't inside `GROUP BY` or an aggregate function."],
      challengePrompt:
        "Group `orders` by `status`, returning `status`, `COUNT(*) AS order_count`, and `SUM(total) AS revenue`, ordered by `revenue DESC`.",
      hints: [
        "Write `SELECT status, COUNT(*) AS order_count, SUM(total) AS revenue FROM orders GROUP BY status ORDER BY revenue DESC;`.",
      ],
      starterFiles: [
        {
          path: "query.sql",
          language: "sql",
          content: `${SHARED_SEED_SQL}

-- TODO: Group orders by status with order_count and revenue
SELECT status, COUNT(*) AS order_count
FROM orders
GROUP BY status;
`,
        },
      ],
      checks: [
        {
          id: "chk-sql-grp-1",
          label: "Groups by status with order_count & revenue (paid = 507.0)",
          type: "sql_assert",
          pythonTest: `assert _last_columns == ["status", "order_count", "revenue"] and _last_rows[0] == ["paid", 7, 507.0]`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-08",
    },
    {
      id: "sql-inner-joins",
      slug: "inner-joins-across-tables",
      moduleId: "sql-mod-2",
      moduleTitle: "Module 2: Aggregations, Joins & Capstone",
      level: "intermediate",
      title: "Combining Tables with INNER JOIN",
      summary: "Connect `orders` with `customers` and `products` using foreign keys.",
      estimatedMinutes: 14,
      runtimeType: "sql",
      objectives: [
        "Join normalized tables on `orders.customer_id = customers.id`.",
        "Use concise table aliases (`o`, `c`, `p`) to keep queries readable.",
      ],
      explanationBlocks: [
        {
          heading: "Why normalized databases split tables",
          paragraphs: [
            "Storing a customer's name and country once in `customers` avoids repeating it across every order. `INNER JOIN` matches rows across tables whenever the join key agrees.",
          ],
          codeExample: {
            language: "sql",
            title: "Joining orders and customers",
            code: `SELECT o.id, c.name, o.total
FROM orders o
INNER JOIN customers c ON o.customer_id = c.id
WHERE o.status = 'paid';`,
          },
        },
      ],
      commonMistakes: ["Ambiguous `id` column reference without prefixing `o.id` or `c.id`."],
      challengePrompt:
        "Join `orders o` with `customers c` (`o.customer_id = c.id`) and `products p` (`o.product_id = p.id`) to return `o.id`, `c.name AS customer_name`, `p.name AS product_name`, and `o.total` for `o.status = 'paid'`, ordered by `o.id ASC`.",
      hints: [
        "Chain two `INNER JOIN` clauses: one for `customers c` and one for `products p`.",
      ],
      starterFiles: [
        {
          path: "query.sql",
          language: "sql",
          content: `${SHARED_SEED_SQL}

-- TODO: Join orders (o), customers (c), and products (p) for paid orders
SELECT o.id, c.name AS customer_name, o.total
FROM orders o
INNER JOIN customers c ON o.customer_id = c.id
WHERE o.status = 'paid'
ORDER BY o.id ASC;
`,
        },
      ],
      checks: [
        {
          id: "chk-sql-join-1",
          label: "Returns 7 paid orders with customer_name and product_name columns",
          type: "sql_assert",
          pythonTest: `assert _last_columns == ["id", "customer_name", "product_name", "total"] and len(_last_rows) == 7 and _last_rows[0][1] == "Aarav Mehta"`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-08",
    },
    {
      id: "sql-capstone-revenue-tier",
      slug: "capstone-revenue-by-tier",
      moduleId: "sql-mod-2",
      moduleTitle: "Module 2: Aggregations, Joins & Capstone",
      level: "intermediate",
      title: "Capstone: Revenue by Customer Tier Report",
      summary: "Join customers & orders, exclude refunds, and rank revenue by subscription tier.",
      estimatedMinutes: 16,
      runtimeType: "sql",
      isProject: true,
      objectives: [
        "Combine `INNER JOIN`, `WHERE`, `GROUP BY`, and `ORDER BY` in an executive analytics query.",
      ],
      explanationBlocks: [
        {
          heading: "Answering real business questions with SQL",
          paragraphs: [
            "Analytics teams combine table joins with aggregation daily: which customer segment drives the most paid revenue, and how many orders did each tier place?",
          ],
        },
      ],
      commonMistakes: ["Including `'refunded'` orders in paid revenue totals."],
      challengePrompt:
        "Write a query joining `orders o` and `customers c` that filters `o.status = 'paid'`, groups by `c.tier`, and returns `c.tier`, `COUNT(*) AS paid_orders`, and `SUM(o.total) AS revenue` sorted by `revenue DESC`.",
      hints: [
        "Join `customers c ON o.customer_id = c.id`, add `WHERE o.status = 'paid'`, `GROUP BY c.tier`, `ORDER BY revenue DESC`.",
      ],
      starterFiles: [
        {
          path: "query.sql",
          language: "sql",
          content: `${SHARED_SEED_SQL}

-- Capstone: Paid revenue & order count by customer tier
SELECT c.tier, COUNT(*) AS paid_orders, SUM(o.total) AS revenue
FROM orders o
-- TODO: complete INNER JOIN, WHERE, GROUP BY, ORDER BY
;
`,
        },
      ],
      checks: [
        {
          id: "chk-sql-cap-1",
          label: "Ranks paid revenue accurately by tier (pro = 272.0, team = 177.0, free = 58.0)",
          type: "sql_assert",
          pythonTest: `assert _last_columns == ["tier", "paid_orders", "revenue"] and _last_rows[0] == ["pro", 5, 272.0] and _last_rows[1] == ["team", 1, 177.0] and _last_rows[2] == ["free", 1, 58.0]`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-08",
    },
  ],
  faqs: [],
  updatedAt: "2026-12-08",
};
