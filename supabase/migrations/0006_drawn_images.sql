-- 서비스 안에서 만든 그림. source 'ai' 는 만든 그림, prompt 는 학생이 적은 장면 설명.
alter table images add column source text not null default 'upload';
alter table images add column prompt text;
