--
-- PostgreSQL database dump
--

\connect patients_db;

\restrict gM9Pgmp1v9qGOfyvyf2vsdT7uEklni2eZum7BOg4PbJtj9y0Ig0UbVBF0N6JDuG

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
-- Name: expediente; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.expediente (
    id_expediente integer NOT NULL,
    peso numeric(5,2),
    estatura numeric(5,2),
    imc numeric(4,2),
    razon_existir character varying(500)
);


ALTER TABLE public.expediente OWNER TO admin;

--
-- Name: expediente_id_expediente_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

ALTER TABLE public.expediente ALTER COLUMN id_expediente ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.expediente_id_expediente_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: paciente; Type: TABLE; Schema: public; Owner: admin
--

CREATE TABLE public.paciente (
    id_paciente integer NOT NULL,
    id_expediente integer,
    id_usuario integer NOT NULL,
    nombre character varying(120) NOT NULL,
    telefono character varying(20),
    correo character varying(100)
);


ALTER TABLE public.paciente OWNER TO admin;

--
-- Name: paciente_id_paciente_seq; Type: SEQUENCE; Schema: public; Owner: admin
--

ALTER TABLE public.paciente ALTER COLUMN id_paciente ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.paciente_id_paciente_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Data for Name: expediente; Type: TABLE DATA; Schema: public; Owner: admin
--

COPY public.expediente (id_expediente, peso, estatura, imc, razon_existir) FROM stdin;
\.


--
-- Data for Name: paciente; Type: TABLE DATA; Schema: public; Owner: admin
--

COPY public.paciente (id_paciente, id_expediente, id_usuario, nombre, telefono, correo) FROM stdin;
\.


--
-- Name: expediente_id_expediente_seq; Type: SEQUENCE SET; Schema: public; Owner: admin
--

SELECT pg_catalog.setval('public.expediente_id_expediente_seq', 1, false);


--
-- Name: paciente_id_paciente_seq; Type: SEQUENCE SET; Schema: public; Owner: admin
--

SELECT pg_catalog.setval('public.paciente_id_paciente_seq', 1, false);


--
-- Name: expediente expediente_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.expediente
    ADD CONSTRAINT expediente_pkey PRIMARY KEY (id_expediente);


--
-- Name: paciente paciente_id_expediente_key; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.paciente
    ADD CONSTRAINT paciente_id_expediente_key UNIQUE (id_expediente);


--
-- Name: paciente paciente_pkey; Type: CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.paciente
    ADD CONSTRAINT paciente_pkey PRIMARY KEY (id_paciente);


--
-- Name: idx_paciente_usuario; Type: INDEX; Schema: public; Owner: admin
--

CREATE INDEX idx_paciente_usuario ON public.paciente USING btree (id_usuario);


--
-- Name: paciente fk_paciente_expediente; Type: FK CONSTRAINT; Schema: public; Owner: admin
--

ALTER TABLE ONLY public.paciente
    ADD CONSTRAINT fk_paciente_expediente FOREIGN KEY (id_expediente) REFERENCES public.expediente(id_expediente) ON DELETE SET NULL;


--
-- PostgreSQL database dump complete
--

\unrestrict gM9Pgmp1v9qGOfyvyf2vsdT7uEklni2eZum7BOg4PbJtj9y0Ig0UbVBF0N6JDuG
