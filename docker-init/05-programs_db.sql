--
-- PostgreSQL database dump
--

\connect programs_db;

\restrict nSTUOf55zQCs078pHmETG9YApiHesAVrAFNWXxI4QiyBf5LwiW6H3IlYTcN6PU4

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
-- Name: cohorte; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.cohorte (
    id_cohorte integer NOT NULL,
    id_paciente integer NOT NULL,
    nombre character varying(120) NOT NULL,
    fecha_cohorte date NOT NULL
);


ALTER TABLE public.cohorte OWNER TO admin;

--
-- Name: cohorte_id_cohorte_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

ALTER TABLE public.cohorte ALTER COLUMN id_cohorte ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.cohorte_id_cohorte_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: curso; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.curso (
    id_curso integer NOT NULL,
    nombre character varying(120) NOT NULL,
    fecha_inicio date,
    fecha_final date,
    descripcion text
);


ALTER TABLE public.curso OWNER TO admin;

--
-- Name: curso_id_curso_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

ALTER TABLE public.curso ALTER COLUMN id_curso ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.curso_id_curso_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: evento; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.evento (
    id_evento integer NOT NULL,
    nombre character varying(120) NOT NULL,
    fecha_inicio date,
    fecha_final date,
    descripcion text
);


ALTER TABLE public.evento OWNER TO admin;

--
-- Name: evento_id_evento_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

ALTER TABLE public.evento ALTER COLUMN id_evento ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.evento_id_evento_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: extra_cohorte; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.extra_cohorte (
    id_extra integer NOT NULL,
    id_cohorte integer NOT NULL,
    id_taller integer,
    id_curso integer,
    id_evento integer,
    CONSTRAINT chk_tipo_actividad_exclusiva CHECK ((((
CASE
    WHEN (id_taller IS NOT NULL) THEN 1
    ELSE 0
END +
CASE
    WHEN (id_curso IS NOT NULL) THEN 1
    ELSE 0
END) +
CASE
    WHEN (id_evento IS NOT NULL) THEN 1
    ELSE 0
END) = 1))
);


ALTER TABLE public.extra_cohorte OWNER TO admin;

--
-- Name: extra_cohorte_id_extra_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

ALTER TABLE public.extra_cohorte ALTER COLUMN id_extra ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.extra_cohorte_id_extra_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: taller; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.taller (
    id_taller integer NOT NULL,
    nombre character varying(120) NOT NULL,
    fecha_inicio date,
    fecha_final date,
    actividades text,
    descripcion text
);


ALTER TABLE public.taller OWNER TO admin;

--
-- Name: taller_id_taller_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

ALTER TABLE public.taller ALTER COLUMN id_taller ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.taller_id_taller_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Data for Name: cohorte; Type: TABLE DATA; Schema: public; Owner: admin
--

COPY public.cohorte (id_cohorte, id_paciente, nombre, fecha_cohorte) FROM stdin;
\.


--
-- Data for Name: curso; Type: TABLE DATA; Schema: public; Owner: admin
--

COPY public.curso (id_curso, nombre, fecha_inicio, fecha_final, descripcion) FROM stdin;
\.


--
-- Data for Name: evento; Type: TABLE DATA; Schema: public; Owner: admin
--

COPY public.evento (id_evento, nombre, fecha_inicio, fecha_final, descripcion) FROM stdin;
\.


--
-- Data for Name: extra_cohorte; Type: TABLE DATA; Schema: public; Owner: admin
--

COPY public.extra_cohorte (id_extra, id_cohorte, id_taller, id_curso, id_evento) FROM stdin;
\.


--
-- Data for Name: taller; Type: TABLE DATA; Schema: public; Owner: admin
--

COPY public.taller (id_taller, nombre, fecha_inicio, fecha_final, actividades, descripcion) FROM stdin;
\.


--
-- Name: cohorte_id_cohorte_seq; Type: SEQUENCE SET; Schema: public; Owner: admin
--

SELECT pg_catalog.setval('public.cohorte_id_cohorte_seq', 1, false);


--
-- Name: curso_id_curso_seq; Type: SEQUENCE SET; Schema: public; Owner: admin
--

SELECT pg_catalog.setval('public.curso_id_curso_seq', 1, false);


--
-- Name: evento_id_evento_seq; Type: SEQUENCE SET; Schema: public; Owner: admin
--

SELECT pg_catalog.setval('public.evento_id_evento_seq', 1, false);


--
-- Name: extra_cohorte_id_extra_seq; Type: SEQUENCE SET; Schema: public; Owner: admin
--

SELECT pg_catalog.setval('public.extra_cohorte_id_extra_seq', 1, false);


--
-- Name: taller_id_taller_seq; Type: SEQUENCE SET; Schema: public; Owner: admin
--

SELECT pg_catalog.setval('public.taller_id_taller_seq', 1, false);


--
-- Name: cohorte cohorte_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.cohorte
    ADD CONSTRAINT cohorte_pkey PRIMARY KEY (id_cohorte);


--
-- Name: curso curso_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.curso
    ADD CONSTRAINT curso_pkey PRIMARY KEY (id_curso);


--
-- Name: evento evento_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.evento
    ADD CONSTRAINT evento_pkey PRIMARY KEY (id_evento);


--
-- Name: extra_cohorte extra_cohorte_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.extra_cohorte
    ADD CONSTRAINT extra_cohorte_pkey PRIMARY KEY (id_extra);


--
-- Name: taller taller_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.taller
    ADD CONSTRAINT taller_pkey PRIMARY KEY (id_taller);


--
-- Name: idx_cohorte_paciente; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_cohorte_paciente ON public.cohorte USING btree (id_paciente);


--
-- Name: idx_extra_cohorte_rel; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_extra_cohorte_rel ON public.extra_cohorte USING btree (id_cohorte);


--
-- Name: extra_cohorte fk_extra_cohorte; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.extra_cohorte
    ADD CONSTRAINT fk_extra_cohorte FOREIGN KEY (id_cohorte) REFERENCES public.cohorte(id_cohorte) ON DELETE CASCADE;


--
-- Name: extra_cohorte fk_extra_curso; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.extra_cohorte
    ADD CONSTRAINT fk_extra_curso FOREIGN KEY (id_curso) REFERENCES public.curso(id_curso) ON DELETE CASCADE;


--
-- Name: extra_cohorte fk_extra_evento; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.extra_cohorte
    ADD CONSTRAINT fk_extra_evento FOREIGN KEY (id_evento) REFERENCES public.evento(id_evento) ON DELETE CASCADE;


--
-- Name: extra_cohorte fk_extra_taller; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.extra_cohorte
    ADD CONSTRAINT fk_extra_taller FOREIGN KEY (id_taller) REFERENCES public.taller(id_taller) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict nSTUOf55zQCs078pHmETG9YApiHesAVrAFNWXxI4QiyBf5LwiW6H3IlYTcN6PU4
