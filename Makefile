# Gebweb and geblang-auth are expected beside this checkout, or name them:
#   make GEBWEB=/path/to/gebweb GEBAUTH=/path/to/geblang-auth
GEBWEB ?= ../gebweb
GEBAUTH ?= ../geblang-auth
export GEBLANG_PATH := $(abspath $(GEBWEB)):$(abspath $(GEBAUTH))

.PHONY: all check test fmt

all: check test

check:
	geblang check --strict src
	geblang check --strict tests

test:
	geblang test tests
	geblang test --runtime evaluator tests

fmt:
	geblang fmt src/*.gb tests/*.gb
