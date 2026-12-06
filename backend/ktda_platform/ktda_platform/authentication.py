from rest_framework.authentication import SessionAuthentication


class SessionAuthenticationWithoutBasicChallenge(SessionAuthentication):
    def authenticate_header(self, request):
        return "Session"
