--
-- PostgreSQL database dump
--

\connect schedule_db;

\restrict IGyFc2ZXr96sXWDfzpfROpdSzpIQn7mPohxNYxj3fZwV8gOlNbP9K9agiJNAGLt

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
-- Name: cita; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.cita (
    id_cita integer NOT NULL,
    id_paciente integer NOT NULL,
    fecha_cita timestamp with time zone NOT NULL,
    estado_cita boolean DEFAULT true
);


ALTER TABLE public.cita OWNER TO admin;

--
-- Name: cita_id_cita_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

ALTER TABLE public.cita ALTER COLUMN id_cita ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.cita_id_cita_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: consulta; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.consulta (
    id_consulta integer NOT NULL,
    id_paciente integer NOT NULL,
    id_cita integer NOT NULL,
    fecha_consulta date NOT NULL,
    estado_consulta boolean DEFAULT true
);


ALTER TABLE public.consulta OWNER TO admin;

--
-- Name: consulta_id_consulta_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

ALTER TABLE public.consulta ALTER COLUMN id_consulta ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.consulta_id_consulta_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Data for Name: cita; Type: TABLE DATA; Schema: public; Owner: admin
--

COPY public.cita (id_cita, id_paciente, fecha_cita, estado_cita) FROM stdin;
\.


--
-- Data for Name: consulta; Type: TABLE DATA; Schema: public; Owner: admin
--

COPY public.consulta (id_consulta, id_paciente, id_cita, fecha_consulta, estado_consulta) FROM stdin;
\.


--
-- Name: cita_id_cita_seq; Type: SEQUENCE SET; Schema: public; Owner: admin
--

SELECT pg_catalog.setval('public.cita_id_cita_seq', 1, false);


--
-- Name: consulta_id_consulta_seq; Type: SEQUENCE SET; Schema: public; Owner: admin
--

SELECT pg_catalog.setval('public.consulta_id_consulta_seq', 1, false);


--
-- Name: cita cita_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.cita
    ADD CONSTRAINT cita_pkey PRIMARY KEY (id_cita);


--
-- Name: consulta consulta_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.consulta
    ADD CONSTRAINT consulta_pkey PRIMARY KEY (id_consulta);


--
-- Name: idx_cita_fecha; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_cita_fecha ON public.cita USING btree (fecha_cita);


--
-- Name: idx_cita_paciente; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_cita_paciente ON public.cita USING btree (id_paciente);


--
-- Name: idx_consulta_paciente; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_consulta_paciente ON public.consulta USING btree (id_paciente);


--
-- Name: consulta fk_consulta_cita; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.consulta
    ADD CONSTRAINT fk_consulta_cita FOREIGN KEY (id_cita) REFERENCES public.cita(id_cita) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict IGyFc2ZXr96sXWDfzpfROpdSzpIQn7mPohxNYxj3fZwV8gOlNbP9K9agiJNAGLt
