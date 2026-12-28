# Gebweb and geblang-auth are expected beside this checkout, or name them:
#   make GEBWEB=/path/to/gebweb GEBAUTH=/path/to/geblang-auth
GEBWEB ?= ../gebweb
GEBAUTH ?= ../geblang-auth
export GEBLANG_PATH := $(abspath $(GEBWEB)):$(abspath $(GEBAUTH))

KEYCLOAK ?= quay.io/keycloak/keycloak:26.8.4
# An address of this machine that containers can reach, for back-channel logout.
HOST_ADDRESS ?= $(firstword $(shell hostname -I 2>/dev/null) host.docker.internal)

.PHONY: all check test fmt interop

all: check test

check:
	geblang check --strict src
	geblang check --strict tests

test:
	geblang test tests
	geblang test --runtime evaluator tests

fmt:
	geblang fmt src/*.gb tests/*.gb

# Needs Docker, Node and Playwright. Keycloak is on 127.0.0.1 and the demo on localhost, so browsers see two sites.
interop:
	docker run -d --rm --name gebweb-auth-keycloak -p 127.0.0.1:18080:8080 \
		-e KC_BOOTSTRAP_ADMIN_USERNAME=admin -e KC_BOOTSTRAP_ADMIN_PASSWORD=admin \
		$(KEYCLOAK) start-dev
	for i in $$(seq 90); do curl -sf -o /dev/null http://127.0.0.1:18080/realms/master && break; sleep 1; done
	cd examples/demo; \
	export LISTEN=0.0.0.0 OIDC_ISSUER=http://127.0.0.1:18080/realms/gebweb-auth-interop OIDC_CLIENT_SECRET=demo-secret; \
	PORT=18097 OIDC_CLIENT_ID=demo-18097 geblang src/demo.gb & first=$$!; \
	PORT=18096 OIDC_CLIENT_ID=demo-18096 OIDC_RESPONSE_MODE=form_post geblang src/demo.gb & second=$$!; \
	sleep 3; node e2e/keycloak.mjs http://127.0.0.1:18080 $(HOST_ADDRESS) 18097:query 18096:form_post; code=$$?; \
	kill $$first $$second; docker stop gebweb-auth-keycloak; exit $$code
