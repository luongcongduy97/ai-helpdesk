-- Custom SQL migration: drizzle-kit does not create extensions.
-- pgvector provides the vector type and HNSW index used for article embeddings.
CREATE EXTENSION IF NOT EXISTS vector;
