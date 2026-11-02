--
-- PostgreSQL database dump
--

\connect diary_db;

\restrict N7X9fSg0AAnxPg4uIxfgkxzm2jXPWxP3pk1bpZ7MK2tidtRkxQcJRWU5stnDSN4

-- Dumped from database version 18.6 (Debian 18.6-1.pgdg13+2)
-- Dumped by pg_dump version 18.6 (Debian 18.6-1.pgdg13+2)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: diario; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.diario (
    id_diario integer NOT NULL,
    id_paciente integer NOT NULL,
    fecha_hora timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    tipo_toma character varying(50),
    lugar_compania character varying(255),
    hambre_inicial smallint,
    tipo_hambre character varying(30),
    estado_emocional character varying(30),
    otro_estado_emocional character varying(255),
    alimentos text,
    atencion_comer smallint,
    saciedad_final smallint,
    pensamientos_post_comida text,
    culpa_post_comida smallint,
    CONSTRAINT chk_atencion_comer CHECK (((atencion_comer >= 1) AND (atencion_comer <= 5))),
    CONSTRAINT chk_culpa_post_comida CHECK (((culpa_post_comida >= 0) AND (culpa_post_comida <= 5))),
    CONSTRAINT chk_hambre_inicial CHECK (((hambre_inicial >= 0) AND (hambre_inicial <= 10))),
    CONSTRAINT chk_saciedad_final CHECK (((saciedad_final >= 0) AND (saciedad_final <= 10)))
);


ALTER TABLE public.diario OWNER TO admin;

--
-- Name: diario_id_diario_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

ALTER TABLE public.diario ALTER COLUMN id_diario ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.diario_id_diario_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Data for Name: diario; Type: TABLE DATA; Schema: public; Owner: admin
--

COPY public.diario (id_diario, id_paciente, fecha_hora, tipo_toma, lugar_compania, hambre_inicial, tipo_hambre, estado_emocional, otro_estado_emocional, alimentos, atencion_comer, saciedad_final, pensamientos_post_comida, culpa_post_comida) FROM stdin;
\.


--
-- Name: diario_id_diario_seq; Type: SEQUENCE SET; Schema: public; Owner: admin
--

SELECT pg_catalog.setval('public.diario_id_diario_seq', 1, false);


--
-- Name: diario diario_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.diario
    ADD CONSTRAINT diario_pkey PRIMARY KEY (id_diario);


--
-- Name: idx_diario_paciente_fecha; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_diario_paciente_fecha ON public.diario USING btree (id_paciente, fecha_hora DESC);


--
-- PostgreSQL database dump complete
--

\unrestrict N7X9fSg0AAnxPg4uIxfgkxzm2jXPWxP3pk1bpZ7MK2tidtRkxQcJRWU5stnDSN4
